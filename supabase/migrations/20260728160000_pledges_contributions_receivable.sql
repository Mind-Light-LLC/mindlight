-- Slice 5a of the Financial Statement Engine: pledges, i.e. contributions
-- receivable.
--
-- Plan: .claude/plans/2026-07-28-financial-statement-engine (spec.md Slice 5,
-- integration-audit.md defect D1). Risk tier RED (financial data + donor PII).
--
-- WHY
-- A pledge is an unconditional promise to give. Under GAAP it is revenue when
-- promised, not when the cash arrives, and the unpaid part is an asset:
-- contributions receivable. It is the accrual line nonprofits most often get
-- wrong, and until now not one of our six CRM adapters read a pledge at all, so
-- the entire receivable was invisible. In the reference artifact it is $678,086
-- gross across a five-year maturity schedule.
--
-- TWO DISTINCTIONS THIS SCHEMA EXISTS TO PRESERVE
--
--  1. Conditional vs unconditional. A conditional promise (a barrier the org
--     has not yet met, e.g. a match or a milestone) is NOT revenue and NOT a
--     receivable. Recognizing one is a real misstatement, so is_conditional
--     defaults to NULL, meaning "we do not know yet", rather than false. The
--     statement engine must exclude anything not positively known to be
--     unconditional.
--  2. Gross vs present value. A multi-year pledge is reported discounted to
--     present value. That needs a discount rate the org chooses with their
--     auditor. The columns exist and stay NULL until then; nothing here invents
--     a rate.
--
-- ADDITIVE / NET-NEW. Idempotent. No destructive alter.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. pledges
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.pledges (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  connector_id uuid references public.integration_connectors(id) on delete set null,

  source text not null default 'manual',
  external_id text,

  -- Donor identity. crm_contact_id is resolved during sync where possible;
  -- donor_external_id always holds the provider's own id so the link can be
  -- repaired later without a resync.
  crm_contact_id uuid references public.crm_contacts(id) on delete set null,
  donor_external_id text,
  donor_name text,

  -- The date the promise was made. This is the REVENUE RECOGNITION date for an
  -- unconditional pledge, and it is frequently a different fiscal year from the
  -- payments, which is the entire reason this table exists.
  promised_at date,

  total_amount    numeric(16,2) not null default 0,
  received_amount numeric(16,2) not null default 0,
  -- The outstanding receivable. Generated so it can never drift from its parts.
  balance_amount  numeric(16,2) generated always as (total_amount - received_amount) stored,

  -- NULL means "not yet determined", which is the honest default: a conditional
  -- promise is not revenue, so guessing false would overstate income.
  is_conditional boolean,
  condition_description text,

  -- Designation as the CRM recorded it. restriction_type stays NULL until a
  -- crm_fund_map turns a fund NAME into a restriction; a free-text fund name is
  -- not evidence of donor restriction on its own.
  fund text,
  campaign text,
  appeal text,
  designations jsonb not null default '[]'::jsonb,
  restriction_type text,
  restriction_purpose text,

  status text not null default 'active',
  expected_final_date date,

  -- Present value of a multi-year pledge. Both NULL until the org sets a
  -- discount rate with their auditor. Nothing computes these yet, on purpose.
  discount_rate numeric(6,4),
  present_value numeric(16,2),

  raw_data jsonb not null default '{}'::jsonb,
  last_sync_run_id uuid references public.integration_sync_runs(id) on delete set null,
  source_system text not null default 'mindlight',
  source_record_id text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

comment on table public.pledges is
  'Unconditional and conditional promises to give. The unpaid balance of an '
  'unconditional pledge is contributions receivable. Read: org members. Writes: '
  'service role / Edge (sync adapters) and org members for manual entry.';
comment on column public.pledges.is_conditional is
  'NULL means not yet determined, which is deliberate: a conditional promise is '
  'not revenue and not a receivable, so defaulting to false would overstate income. '
  'The statement engine counts only pledges positively known to be unconditional.';
comment on column public.pledges.present_value is
  'Discounted value of a multi-year pledge. NULL until the org sets a discount rate '
  'with their auditor. Nothing in the codebase invents a rate.';
comment on column public.pledges.restriction_type is
  'NULL until a crm_fund_map resolves the fund name to a restriction. A free-text '
  'fund name is not evidence of donor restriction on its own.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pledges_status_check'
                   and conrelid = 'public.pledges'::regclass) then
    alter table public.pledges add constraint pledges_status_check
      check (status in ('active', 'fulfilled', 'written_off', 'cancelled'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'pledges_restriction_check'
                   and conrelid = 'public.pledges'::regclass) then
    alter table public.pledges add constraint pledges_restriction_check
      check (restriction_type is null
             or restriction_type in ('unrestricted', 'temporarily', 'permanently'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'pledges_amounts_check'
                   and conrelid = 'public.pledges'::regclass) then
    alter table public.pledges add constraint pledges_amounts_check
      check (total_amount >= 0 and received_amount >= 0);
  end if;
end$$;

-- Upsert key for synced pledges. Partial so manual pledges (no external_id)
-- are not forced into a single row per org.
create unique index if not exists uniq_pledges_source_external
  on public.pledges (nonprofit_id, source, external_id)
  where external_id is not null;

create index if not exists idx_pledges_nonprofit on public.pledges (nonprofit_id, status);
create index if not exists idx_pledges_contact on public.pledges (crm_contact_id);
create index if not exists idx_pledges_promised_at on public.pledges (nonprofit_id, promised_at);

-- ────────────────────────────────────────────────────────────────────────────
-- 2. pledge_installments: the payment schedule, which IS the maturity schedule
--    a financial statement discloses.
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.pledge_installments (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  pledge_id uuid not null references public.pledges(id) on delete cascade,

  -- Position in the schedule as the provider returned it. Stable upsert key
  -- when the provider gives its installments no ids of their own.
  sequence_number integer not null default 0,
  external_id text,

  due_date date,
  amount numeric(16,2) not null default 0,
  received_amount numeric(16,2) not null default 0,
  received_at date,

  status text not null default 'scheduled',

  raw_data jsonb not null default '{}'::jsonb,
  source_system text not null default 'mindlight',
  source_record_id text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

comment on table public.pledge_installments is
  'Scheduled payments on a pledge. Grouped by due date this is the contributions '
  'receivable maturity schedule a financial statement discloses, and it is what '
  'splits the receivable into current and non-current.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pledge_installments_status_check'
                   and conrelid = 'public.pledge_installments'::regclass) then
    alter table public.pledge_installments add constraint pledge_installments_status_check
      check (status in ('scheduled', 'received', 'past_due', 'written_off'));
  end if;
end$$;

create unique index if not exists uniq_pledge_installments_seq
  on public.pledge_installments (pledge_id, sequence_number);
create index if not exists idx_pledge_installments_due
  on public.pledge_installments (nonprofit_id, due_date);

-- ────────────────────────────────────────────────────────────────────────────
-- 3. updated_at triggers
-- ────────────────────────────────────────────────────────────────────────────

drop trigger if exists set_pledges_updated_at on public.pledges;
create trigger set_pledges_updated_at before update on public.pledges
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_pledge_installments_updated_at on public.pledge_installments;
create trigger set_pledge_installments_updated_at before update on public.pledge_installments
  for each row execute function public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 4. RLS. Membership-scoped rather than gated on
--    feature:financial_command_center: a pledge is fundraising data a
--    development lead works with daily, not only finance data. No anon access.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.pledges             enable row level security;
alter table public.pledge_installments enable row level security;

drop policy if exists pledges_org_read on public.pledges;
create policy pledges_org_read on public.pledges
  for select using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());
drop policy if exists pledges_org_write on public.pledges;
create policy pledges_org_write on public.pledges
  for all using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());
drop policy if exists pledges_service_all on public.pledges;
create policy pledges_service_all on public.pledges
  for all to service_role using (true) with check (true);

drop policy if exists pledge_installments_org_read on public.pledge_installments;
create policy pledge_installments_org_read on public.pledge_installments
  for select using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());
drop policy if exists pledge_installments_org_write on public.pledge_installments;
create policy pledge_installments_org_write on public.pledge_installments
  for all using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());
drop policy if exists pledge_installments_service_all on public.pledge_installments;
create policy pledge_installments_service_all on public.pledge_installments
  for all to service_role using (true) with check (true);

-- ────────────────────────────────────────────────────────────────────────────
-- 5. The maturity schedule, as a view.
--    Counts ONLY pledges positively known to be unconditional. A conditional
--    promise is not a receivable, and an undetermined one is not either until
--    someone says so.
-- ────────────────────────────────────────────────────────────────────────────

create or replace view public.v_contributions_receivable_maturity
  with (security_invoker = on) as
select
  p.nonprofit_id,
  extract(year from i.due_date)::integer as due_year,
  count(*)                                as installment_count,
  sum(i.amount - i.received_amount)       as amount_outstanding
from public.pledge_installments i
join public.pledges p on p.id = i.pledge_id
where p.deleted_at is null
  and i.deleted_at is null
  and p.status = 'active'
  and p.is_conditional is false
  and i.status in ('scheduled', 'past_due')
  and i.due_date is not null
  and (i.amount - i.received_amount) > 0
group by p.nonprofit_id, extract(year from i.due_date);

comment on view public.v_contributions_receivable_maturity is
  'Outstanding pledge installments by due year: the contributions receivable '
  'maturity schedule. Excludes conditional and undetermined pledges, which are '
  'not receivables. Gross, not discounted to present value.';

commit;
