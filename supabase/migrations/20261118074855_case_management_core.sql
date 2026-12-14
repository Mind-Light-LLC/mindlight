-- 20261118074855_case_management_core.sql
--
-- Allocated by: npm run migrations:new -- case_management_core
--
-- Case management core for the four-room direction (D-2026-11-17b): Cases,
-- Verification, Financials payment cards, Auditing. Eight tables that hang off
-- the existing case spine (20260905191223_case_management_spine.sql) instead of
-- duplicating it:
--
--   people               one human at org scope (existing). Unchanged.
--   program_enrollments  person x program, what a caseworker calls a case
--                        (existing). Unchanged. Its intake fields, stages and
--                        services stay generated configuration in
--                        nonprofit_programs.workspace_config.program_case_v1.
--
--   households           the unit eligibility is measured on. Links people
--                        through household_members.
--   household_members    person x household, with relationship.
--   resident_consents    timestamped release of information and other consents
--                        a resident gives through the verify link or on paper.
--                        The exact consent text is pinned by its sha256 hash.
--   eligibility_receipts the proof: income band, percent of AMI or of the
--                        poverty line, household size, assurance tier 1 to 3,
--                        source, receipt hash, approver, approved_at,
--                        expires_at. Never an income amount, bank or payroll
--                        detail: the band is the record.
--   eligibility_passes   the Wallet pass issued from one approved receipt:
--                        status, serial, good-through date, revoked_at.
--   case_messages        texts and notes to and from a resident: direction,
--                        channel, original and translated text, attachment
--                        refs.
--   case_checklist_items per-enrollment checklist rows for a program, keyed by
--                        an item key the program's configuration names.
--   assistance_requests  a payment request for a household: payee, amount,
--                        fund, status, and the receipt it is locked to.
--
-- Database rules, not code conventions
--   1. An assistance request cannot become approved unless it names an
--      eligibility receipt for the same household and organization that is
--      approved, not revoked, and not expired at that moment. It cannot become
--      paid without having been approved, and its money fields freeze once
--      approved. (_internal.assistance_requests_guard)
--   2. An eligibility receipt becomes approved only by an approver (org
--      leadership, or an active nonprofit_team row whose operator_role is
--      approver, admin or owner), who is stamped as approved_by with
--      approved_at = now(). Its evidence fields freeze once approved.
--      (_internal.eligibility_receipts_guard)
--   3. A confidential household (households.restricted, or any member who is
--      restricted-effective under the spine's rule) never gets a Wallet pass,
--      and a pass needs an approved, unexpired receipt and cannot outlive it.
--      (_internal.eligibility_passes_guard)
--   4. An outbound message to a confidential resident is always sent from the
--      neutral sender. (_internal.case_messages_guard)
--
-- Confidentiality
--   Reuses the spine's rule: a person is restricted-effective when
--   people.restricted is true or they hold any enrollment in a program with
--   nonprofit_programs.confidential. A household is restricted-effective when
--   households.restricted is true or any active member is. Restricted rows are
--   visible only to org leadership, platform admins, the staff member who
--   created the household, and the owner of an enrollment of one of its
--   members. Person-keyed tables are gated by public.can_see_person();
--   household-keyed tables by public.can_see_household().
--
-- Auditing
--   There is no auditor role on nonprofit_team today (operator_role is viewer,
--   operator, approver, admin or owner). Auditing reads ride on leadership,
--   which already sees every row here. A dedicated auditor role is a separate
--   decision and a separate migration.
--
-- Born-open
--   The default ACL on public grants authenticated (and on supabase_admin
--   objects anon) every privilege on new tables and EXECUTE on new functions.
--   The REVOKEs below are the load-bearing lines.
--
-- Additive only. RLS on every table. Every policy names its role. No backfill.

begin;

-- ---------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER, empty search_path, schema-qualified, revoked from
-- public and anon. Each returns a boolean about the caller or a row's state.
-- ---------------------------------------------------------------------------

-- Who may approve eligibility and payments: leadership, or an active team row
-- whose operator_role is approver, admin or owner.
create or replace function _internal.is_case_approver(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select _internal.is_tenant_leader(p_nonprofit_id)
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = auth.uid()
        and t.status = 'active'
        and t.operator_role in ('approver', 'admin', 'owner')
    )
$$;
revoke all on function _internal.is_case_approver(text) from public;
revoke all on function _internal.is_case_approver(text) from anon;
grant execute on function _internal.is_case_approver(text) to authenticated;
grant execute on function _internal.is_case_approver(text) to service_role;
comment on function _internal.is_case_approver(text) is
  'True when the caller may approve eligibility receipts and assistance payments for the org: leadership, or an active nonprofit_team row with operator_role approver, admin or owner.';

-- Whether a person is restricted-effective (the spine's rule, as a fact about
-- the person rather than about the caller).
create or replace function _internal.person_restricted(p_person_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.people p
    where p.id = p_person_id
      and (
        p.restricted
        or exists (
          select 1
          from public.program_enrollments e
          join public.nonprofit_programs np on np.id = e.program_id
          where e.person_id = p.id
            and np.confidential
        )
      )
  )
$$;
revoke all on function _internal.person_restricted(uuid) from public;
revoke all on function _internal.person_restricted(uuid) from anon;
grant execute on function _internal.person_restricted(uuid) to authenticated;
grant execute on function _internal.person_restricted(uuid) to service_role;
comment on function _internal.person_restricted(uuid) is
  'True when the person is restricted-effective: people.restricted, or any enrollment in a confidential program. Same rule as public.person_visible().';

-- Tables first: the helpers below reference them.

-- ---------------------------------------------------------------------------
-- households
-- ---------------------------------------------------------------------------
create table if not exists public.households (
  id                uuid primary key default gen_random_uuid(),
  nonprofit_id      text not null references public.nonprofits(id) on delete cascade,
  tenant_id         text not null generated always as (nonprofit_id) stored,
  display_name      text not null check (length(btrim(display_name)) > 0),
  head_person_id    uuid references public.people(id) on delete set null,
  declared_size     integer check (declared_size is null or declared_size between 1 and 30),
  city              text,
  state             text,
  postal_code       text,
  restricted        boolean not null default false,
  created_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
comment on table public.households is
  'The unit eligibility is measured on. People join through household_members. restricted marks a confidential household (for example domestic violence); a household is also restricted-effective when any active member is. Gated by public.household_visible().';

-- ---------------------------------------------------------------------------
-- household_members
-- ---------------------------------------------------------------------------
create table if not exists public.household_members (
  id                 uuid primary key default gen_random_uuid(),
  nonprofit_id       text not null references public.nonprofits(id) on delete cascade,
  tenant_id          text not null generated always as (nonprofit_id) stored,
  household_id       uuid not null references public.households(id) on delete cascade,
  person_id          uuid not null references public.people(id) on delete cascade,
  relationship       text not null default 'other'
                       check (relationship in ('head', 'spouse_partner', 'child', 'parent', 'other_relative', 'other')),
  counts_toward_size boolean not null default true,
  joined_on          date not null default current_date,
  left_on            date,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  constraint household_members_left_after_joined check (left_on is null or left_on >= joined_on)
);
comment on table public.household_members is
  'Person x household. A person may move between households over time; left_on closes a membership. Readable when both the household and the person are visible to the caller.';

-- ---------------------------------------------------------------------------
-- resident_consents
-- ---------------------------------------------------------------------------
create table if not exists public.resident_consents (
  id                   uuid primary key default gen_random_uuid(),
  nonprofit_id         text not null references public.nonprofits(id) on delete cascade,
  tenant_id            text not null generated always as (nonprofit_id) stored,
  person_id            uuid not null references public.people(id) on delete cascade,
  household_id         uuid references public.households(id) on delete set null,
  enrollment_id        uuid references public.program_enrollments(id) on delete set null,
  consent_kind         text not null
                         check (consent_kind in ('release_of_information', 'income_verification', 'text_messages', 'wallet_pass')),
  scope                text not null check (length(btrim(scope)) > 0),
  method               text not null
                         check (method in ('verify_link', 'paper', 'in_person', 'phone_recorded')),
  consent_text_version text not null,
  consent_text_sha256  text not null check (consent_text_sha256 ~ '^[0-9a-f]{64}$'),
  granted_at           timestamptz not null,
  expires_at           timestamptz,
  revoked_at           timestamptz,
  revocation_reason    text,
  evidence             jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  recorded_by          uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  constraint resident_consents_expiry_after_grant check (expires_at is null or expires_at > granted_at),
  constraint resident_consents_revocation_dated check ((revocation_reason is null) or (revoked_at is not null))
);
comment on table public.resident_consents is
  'A consent a resident gave, timestamped: release of information, income verification, texts, Wallet pass. consent_text_sha256 pins the exact words shown. Append-only from the browser except revoked_at and revocation_reason.';

-- ---------------------------------------------------------------------------
-- eligibility_receipts
-- ---------------------------------------------------------------------------
create table if not exists public.eligibility_receipts (
  id                 uuid primary key default gen_random_uuid(),
  nonprofit_id       text not null references public.nonprofits(id) on delete cascade,
  tenant_id          text not null generated always as (nonprofit_id) stored,
  household_id       uuid not null references public.households(id) on delete cascade,
  applicant_person_id uuid references public.people(id) on delete set null,
  enrollment_id      uuid references public.program_enrollments(id) on delete set null,
  program_id         uuid references public.nonprofit_programs(id) on delete set null,
  consent_id         uuid references public.resident_consents(id) on delete restrict,
  income_band        text not null check (length(btrim(income_band)) > 0),
  income_basis       text not null check (income_basis in ('ami', 'fpl')),
  income_percent     numeric(6, 2) check (income_percent is null or income_percent between 0 and 1000),
  household_size     integer not null check (household_size between 1 and 30),
  assurance_tier     smallint not null check (assurance_tier between 1 and 3),
  source             text not null
                       check (source in ('bank', 'payroll', 'irs_transcript', 'document', 'self_attestation')),
  receipt_hash       text not null check (receipt_hash ~ '^[0-9a-f]{64}$'),
  status             text not null default 'pending'
                       check (status in ('pending', 'approved', 'rejected', 'revoked', 'superseded')),
  approved_by        uuid references auth.users(id) on delete set null,
  approved_at        timestamptz,
  expires_at         timestamptz,
  revoked_at         timestamptz,
  decision_reason    text,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  constraint eligibility_receipts_approval_complete check (
    status not in ('approved', 'revoked', 'superseded')
    or (approved_by is not null and approved_at is not null and expires_at is not null and expires_at > approved_at)
  ),
  constraint eligibility_receipts_revocation_dated check ((status = 'revoked') = (revoked_at is not null))
);
comment on table public.eligibility_receipts is
  'Proof of eligibility for one household: income band, percent of AMI or the federal poverty line, household size, assurance tier (1 self-attested, 2 documents, 3 bank, payroll or IRS data), source and a sha256 of the underlying evidence. Never an income amount or account detail. Approved only by an approver; frozen once approved.';

-- ---------------------------------------------------------------------------
-- eligibility_passes
-- ---------------------------------------------------------------------------
create table if not exists public.eligibility_passes (
  id                uuid primary key default gen_random_uuid(),
  nonprofit_id      text not null references public.nonprofits(id) on delete cascade,
  tenant_id         text not null generated always as (nonprofit_id) stored,
  household_id      uuid not null references public.households(id) on delete cascade,
  receipt_id        uuid not null references public.eligibility_receipts(id) on delete restrict,
  serial            text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  platform          text check (platform is null or platform in ('apple', 'google')),
  status            text not null default 'issued' check (status in ('issued', 'revoked', 'expired')),
  good_through      date not null,
  issued_by         uuid references auth.users(id) on delete set null,
  issued_at         timestamptz not null default now(),
  revoked_at        timestamptz,
  revocation_reason text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint eligibility_passes_revocation_dated check ((status = 'revoked') = (revoked_at is not null))
);
comment on table public.eligibility_passes is
  'An eligibility pass in Apple or Google Wallet, issued from one approved receipt. The pass shows first name and last initial, income band, household size, programs and good-through date, never income, bank or notes; those are rendered at issue time, not stored here. Confidential households never get one.';

-- ---------------------------------------------------------------------------
-- case_messages
-- ---------------------------------------------------------------------------
create table if not exists public.case_messages (
  id                  uuid primary key default gen_random_uuid(),
  nonprofit_id        text not null references public.nonprofits(id) on delete cascade,
  tenant_id           text not null generated always as (nonprofit_id) stored,
  person_id           uuid not null references public.people(id) on delete cascade,
  household_id        uuid references public.households(id) on delete set null,
  enrollment_id       uuid references public.program_enrollments(id) on delete set null,
  direction           text not null check (direction in ('inbound', 'outbound')),
  channel             text not null check (channel in ('sms', 'imessage', 'email', 'web', 'phone', 'in_person')),
  sender_identity     text not null default 'agency' check (sender_identity in ('agency', 'neutral')),
  original_text       text not null,
  original_language   text,
  translated_text     text,
  translated_language text,
  attachment_refs     jsonb not null default '[]'::jsonb check (jsonb_typeof(attachment_refs) = 'array'),
  delivery_status     text not null default 'recorded'
                        check (delivery_status in ('recorded', 'queued', 'sent', 'delivered', 'failed', 'received')),
  provider_message_id text,
  sent_by             uuid references auth.users(id) on delete set null,
  occurred_at         timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  constraint case_messages_translation_paired check ((translated_text is null) = (translated_language is null))
);
comment on table public.case_messages is
  'Messages to and from a resident: direction, channel, the original text and its translation, attachment references (storage paths, never inline files). Outbound messages to a confidential resident always use the neutral sender. Append-only from the browser.';

-- ---------------------------------------------------------------------------
-- case_checklist_items
-- ---------------------------------------------------------------------------
create table if not exists public.case_checklist_items (
  id            uuid primary key default gen_random_uuid(),
  nonprofit_id  text not null references public.nonprofits(id) on delete cascade,
  tenant_id     text not null generated always as (nonprofit_id) stored,
  enrollment_id uuid not null references public.program_enrollments(id) on delete cascade,
  program_id    uuid not null references public.nonprofit_programs(id) on delete cascade,
  person_id     uuid not null references public.people(id) on delete cascade,
  item_key      text not null check (item_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  label         text not null check (length(btrim(label)) > 0),
  required      boolean not null default true,
  status        text not null default 'open' check (status in ('open', 'done', 'waived', 'not_applicable')),
  due_on        date,
  consent_id    uuid references public.resident_consents(id) on delete set null,
  receipt_id    uuid references public.eligibility_receipts(id) on delete set null,
  completed_by  uuid references auth.users(id) on delete set null,
  completed_at  timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  constraint case_checklist_items_completion_dated check ((status in ('done', 'waived')) = (completed_at is not null))
);
comment on table public.case_checklist_items is
  'One checklist row per enrollment per item. item_key names an item from the program''s configuration; label is denormalized so history survives edits. A done row may point at the consent or receipt that satisfied it.';

-- ---------------------------------------------------------------------------
-- assistance_requests
-- ---------------------------------------------------------------------------
create table if not exists public.assistance_requests (
  id               uuid primary key default gen_random_uuid(),
  nonprofit_id     text not null references public.nonprofits(id) on delete cascade,
  tenant_id        text not null generated always as (nonprofit_id) stored,
  household_id     uuid not null references public.households(id) on delete restrict,
  enrollment_id    uuid references public.program_enrollments(id) on delete set null,
  program_id       uuid references public.nonprofit_programs(id) on delete set null,
  receipt_id       uuid references public.eligibility_receipts(id) on delete restrict,
  fund_id          uuid references public.nonprofit_funds(id) on delete restrict,
  payee_kind       text not null check (payee_kind in ('landlord', 'utility', 'vendor', 'resident', 'other')),
  payee_name       text not null check (length(btrim(payee_name)) > 0),
  payee_vendor_id  uuid references public.vendors(id) on delete set null,
  amount_cents     bigint not null check (amount_cents > 0),
  currency         text not null default 'USD' check (currency = 'USD'),
  purpose          text not null check (length(btrim(purpose)) > 0),
  status           text not null default 'draft'
                     check (status in ('draft', 'submitted', 'approved', 'rejected', 'paid', 'cancelled')),
  requested_by     uuid references auth.users(id) on delete set null,
  approved_by      uuid references auth.users(id) on delete set null,
  approved_at      timestamptz,
  paid_at          timestamptz,
  decision_reason  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint assistance_requests_approval_complete check (
    status not in ('approved', 'paid')
    or (receipt_id is not null and approved_by is not null and approved_at is not null)
  ),
  constraint assistance_requests_paid_dated check ((status = 'paid') = (paid_at is not null))
);
comment on table public.assistance_requests is
  'A payment request for a household: payee, amount in cents, fund, status. Locked to proof: it cannot be approved without an approved, unexpired eligibility receipt for the same household (_internal.assistance_requests_guard), cannot be paid without approval, and its money fields freeze once approved.';

-- ---------------------------------------------------------------------------
-- Household helpers (need the tables above).
-- ---------------------------------------------------------------------------

-- Whether a household is restricted-effective.
create or replace function _internal.household_restricted(p_household_id uuid, p_restricted boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_restricted, false)
    or exists (
      select 1 from public.households h
      where h.id = p_household_id and h.restricted
    )
    or exists (
      select 1 from public.household_members hm
      where hm.household_id = p_household_id
        and hm.deleted_at is null
        and hm.left_on is null
        and _internal.person_restricted(hm.person_id)
    )
$$;
revoke all on function _internal.household_restricted(uuid, boolean) from public;
revoke all on function _internal.household_restricted(uuid, boolean) from anon;
grant execute on function _internal.household_restricted(uuid, boolean) to authenticated;
grant execute on function _internal.household_restricted(uuid, boolean) to service_role;
comment on function _internal.household_restricted(uuid, boolean) is
  'True when the household is confidential: the passed restricted flag, the stored flag, or any active member who is restricted-effective.';

-- Whether the caller owns an enrollment of one of the household's members.
create or replace function _internal.household_assigned(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members hm
    join public.program_enrollments e on e.person_id = hm.person_id
    where hm.household_id = p_household_id
      and hm.deleted_at is null
      and e.deleted_at is null
      and e.owner_profile_id = auth.uid()
  )
$$;
revoke all on function _internal.household_assigned(uuid) from public;
revoke all on function _internal.household_assigned(uuid) from anon;
grant execute on function _internal.household_assigned(uuid) to authenticated;
grant execute on function _internal.household_assigned(uuid) to service_role;
comment on function _internal.household_assigned(uuid) is
  'True when the caller owns an enrollment (is the caseworker) of one of the household''s members.';

-- Read gate on a household's own columns, so it holds under INSERT ... RETURNING
-- (same reason as public.person_visible in the spine).
create or replace function public.household_visible(
  p_nonprofit_id text,
  p_restricted boolean,
  p_created_by uuid,
  p_household_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select _internal.is_member_of_tenant(p_nonprofit_id)
    and (
      _internal.is_tenant_leader(p_nonprofit_id)
      or _internal.is_platform_admin()
      or p_created_by = auth.uid()
      or _internal.household_assigned(p_household_id)
      or not _internal.household_restricted(p_household_id, p_restricted)
    )
$$;
revoke all on function public.household_visible(text, boolean, uuid, uuid) from public;
revoke all on function public.household_visible(text, boolean, uuid, uuid) from anon;
grant execute on function public.household_visible(text, boolean, uuid, uuid) to authenticated;
grant execute on function public.household_visible(text, boolean, uuid, uuid) to service_role;
comment on function public.household_visible(text, boolean, uuid, uuid) is
  'Confidentiality gate for households, evaluated on the row''s own columns. A restricted-effective household is visible only to org leadership, platform admins, its creator, and the caseworker of one of its members.';

create or replace function public.can_see_household(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.households h
    where h.id = p_household_id
      and h.deleted_at is null
      and public.household_visible(h.nonprofit_id, h.restricted, h.created_by, h.id)
  )
$$;
revoke all on function public.can_see_household(uuid) from public;
revoke all on function public.can_see_household(uuid) from anon;
grant execute on function public.can_see_household(uuid) to authenticated;
grant execute on function public.can_see_household(uuid) to service_role;
comment on function public.can_see_household(uuid) is
  'public.household_visible() by household id, for household-keyed tables. Returns a boolean about the caller, never a row.';

-- Who may change a household and its membership: leadership, its creator, or
-- the caseworker of one of its members.
create or replace function _internal.can_edit_household(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.households h
    where h.id = p_household_id
      and h.deleted_at is null
      and _internal.is_member_of_tenant(h.nonprofit_id)
      and (
        _internal.is_tenant_leader(h.nonprofit_id)
        or h.created_by = auth.uid()
        or _internal.household_assigned(h.id)
      )
  )
$$;
revoke all on function _internal.can_edit_household(uuid) from public;
revoke all on function _internal.can_edit_household(uuid) from anon;
grant execute on function _internal.can_edit_household(uuid) to authenticated;
grant execute on function _internal.can_edit_household(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Guards (BEFORE triggers). The browser path stamps auth.uid(); the service
-- role path (auth.uid() is null) must supply approved_by itself.
-- ---------------------------------------------------------------------------

create or replace function _internal.eligibility_receipts_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and new.status <> 'pending' then
      raise exception 'eligibility_receipts: a new receipt starts pending' using errcode = 'check_violation';
    end if;
    if new.status <> 'approved' then
      return new;
    end if;
  end if;

  if tg_op = 'UPDATE' and old.status in ('approved', 'revoked', 'superseded') then
    if new.household_id is distinct from old.household_id
      or new.income_band is distinct from old.income_band
      or new.income_basis is distinct from old.income_basis
      or new.income_percent is distinct from old.income_percent
      or new.household_size is distinct from old.household_size
      or new.assurance_tier is distinct from old.assurance_tier
      or new.source is distinct from old.source
      or new.receipt_hash is distinct from old.receipt_hash
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.expires_at is distinct from old.expires_at then
      raise exception 'eligibility_receipts: an approved receipt is frozen; record a new one' using errcode = 'check_violation';
    end if;
    if old.status <> 'approved' and new.status is distinct from old.status then
      raise exception 'eligibility_receipts: a % receipt cannot change status', old.status using errcode = 'check_violation';
    end if;
    if new.status not in ('approved', 'revoked', 'superseded') then
      raise exception 'eligibility_receipts: an approved receipt can only be revoked or superseded' using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    if auth.uid() is not null then
      if not _internal.is_case_approver(new.nonprofit_id) then
        raise exception 'eligibility_receipts: only an approver can approve eligibility' using errcode = 'insufficient_privilege';
      end if;
      new.approved_by := auth.uid();
    end if;
    new.approved_at := now();
    if new.expires_at is null or new.expires_at <= now() then
      raise exception 'eligibility_receipts: approval needs an expires_at in the future' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function _internal.eligibility_receipts_guard() from public;
revoke all on function _internal.eligibility_receipts_guard() from anon;

create or replace function _internal.assistance_requests_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status in ('approved', 'paid') then
    if new.household_id is distinct from old.household_id
      or new.receipt_id is distinct from old.receipt_id
      or new.fund_id is distinct from old.fund_id
      or new.payee_kind is distinct from old.payee_kind
      or new.payee_name is distinct from old.payee_name
      or new.payee_vendor_id is distinct from old.payee_vendor_id
      or new.amount_cents is distinct from old.amount_cents
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at then
      raise exception 'assistance_requests: an approved request is frozen; cancel it and raise a new one' using errcode = 'check_violation';
    end if;
  end if;

  if new.status = 'paid' and (tg_op = 'INSERT' or old.status not in ('approved', 'paid')) then
    raise exception 'assistance_requests: a request must be approved before it is paid' using errcode = 'check_violation';
  end if;

  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    if not exists (
      select 1 from public.eligibility_receipts r
      where r.id = new.receipt_id
        and r.nonprofit_id = new.nonprofit_id
        and r.household_id = new.household_id
        and r.status = 'approved'
        and r.deleted_at is null
        and r.approved_at is not null
        and r.expires_at > now()
    ) then
      raise exception 'assistance_requests: approval needs an approved, unexpired eligibility receipt for this household'
        using errcode = 'check_violation';
    end if;
    if auth.uid() is not null then
      if not _internal.is_case_approver(new.nonprofit_id) then
        raise exception 'assistance_requests: only an approver can approve a payment' using errcode = 'insufficient_privilege';
      end if;
      new.approved_by := auth.uid();
    end if;
    new.approved_at := now();
  end if;
  return new;
end;
$$;
revoke all on function _internal.assistance_requests_guard() from public;
revoke all on function _internal.assistance_requests_guard() from anon;

create or replace function _internal.eligibility_passes_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires timestamptz;
begin
  if tg_op = 'UPDATE' and (
    new.receipt_id is distinct from old.receipt_id
    or new.household_id is distinct from old.household_id
    or new.serial is distinct from old.serial
    or new.good_through > old.good_through
  ) then
    raise exception 'eligibility_passes: a pass cannot be moved, re-serialed or extended; issue a new one' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' then
    return new;
  end if;

  if _internal.household_restricted(new.household_id, null) then
    raise exception 'eligibility_passes: confidential households never get a Wallet pass' using errcode = 'check_violation';
  end if;
  select r.expires_at into v_expires
  from public.eligibility_receipts r
  where r.id = new.receipt_id
    and r.nonprofit_id = new.nonprofit_id
    and r.household_id = new.household_id
    and r.status = 'approved'
    and r.deleted_at is null
    and r.expires_at > now();
  if v_expires is null then
    raise exception 'eligibility_passes: a pass needs an approved, unexpired receipt for this household' using errcode = 'check_violation';
  end if;
  if new.good_through > v_expires::date then
    raise exception 'eligibility_passes: a pass cannot outlive its receipt' using errcode = 'check_violation';
  end if;
  if auth.uid() is not null then
    if not _internal.is_case_approver(new.nonprofit_id) then
      raise exception 'eligibility_passes: only an approver can issue a pass' using errcode = 'insufficient_privilege';
    end if;
    new.issued_by := auth.uid();
  end if;
  return new;
end;
$$;
revoke all on function _internal.eligibility_passes_guard() from public;
revoke all on function _internal.eligibility_passes_guard() from anon;

create or replace function _internal.case_messages_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.direction = 'outbound'
    and (
      _internal.person_restricted(new.person_id)
      or (new.household_id is not null and _internal.household_restricted(new.household_id, null))
    ) then
    new.sender_identity := 'neutral';
  end if;
  return new;
end;
$$;
revoke all on function _internal.case_messages_guard() from public;
revoke all on function _internal.case_messages_guard() from anon;

drop trigger if exists eligibility_receipts_guard on public.eligibility_receipts;
create trigger eligibility_receipts_guard
  before insert or update on public.eligibility_receipts
  for each row execute function _internal.eligibility_receipts_guard();

drop trigger if exists assistance_requests_guard on public.assistance_requests;
create trigger assistance_requests_guard
  before insert or update on public.assistance_requests
  for each row execute function _internal.assistance_requests_guard();

drop trigger if exists eligibility_passes_guard on public.eligibility_passes;
create trigger eligibility_passes_guard
  before insert or update on public.eligibility_passes
  for each row execute function _internal.eligibility_passes_guard();

drop trigger if exists case_messages_guard on public.case_messages;
create trigger case_messages_guard
  before insert on public.case_messages
  for each row execute function _internal.case_messages_guard();

-- updated_at on every table.
drop trigger if exists set_households_updated_at on public.households;
create trigger set_households_updated_at before update on public.households
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_household_members_updated_at on public.household_members;
create trigger set_household_members_updated_at before update on public.household_members
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_resident_consents_updated_at on public.resident_consents;
create trigger set_resident_consents_updated_at before update on public.resident_consents
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_eligibility_receipts_updated_at on public.eligibility_receipts;
create trigger set_eligibility_receipts_updated_at before update on public.eligibility_receipts
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_eligibility_passes_updated_at on public.eligibility_passes;
create trigger set_eligibility_passes_updated_at before update on public.eligibility_passes
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_case_messages_updated_at on public.case_messages;
create trigger set_case_messages_updated_at before update on public.case_messages
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_case_checklist_items_updated_at on public.case_checklist_items;
create trigger set_case_checklist_items_updated_at before update on public.case_checklist_items
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_assistance_requests_updated_at on public.assistance_requests;
create trigger set_assistance_requests_updated_at before update on public.assistance_requests
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_households_nonprofit_active on public.households (nonprofit_id) where deleted_at is null;
create index if not exists idx_households_head on public.households (head_person_id) where head_person_id is not null;
create unique index if not exists idx_household_members_open_once
  on public.household_members (household_id, person_id) where deleted_at is null and left_on is null;
create index if not exists idx_household_members_person on public.household_members (person_id);
create index if not exists idx_household_members_nonprofit on public.household_members (nonprofit_id);
create index if not exists idx_resident_consents_person on public.resident_consents (person_id, consent_kind, granted_at desc);
create index if not exists idx_resident_consents_household on public.resident_consents (household_id) where household_id is not null;
create index if not exists idx_resident_consents_nonprofit on public.resident_consents (nonprofit_id, granted_at desc);
create index if not exists idx_eligibility_receipts_household on public.eligibility_receipts (household_id, status, expires_at desc);
create index if not exists idx_eligibility_receipts_nonprofit_status on public.eligibility_receipts (nonprofit_id, status);
create index if not exists idx_eligibility_receipts_consent on public.eligibility_receipts (consent_id) where consent_id is not null;
create index if not exists idx_eligibility_passes_household on public.eligibility_passes (household_id, status);
create index if not exists idx_eligibility_passes_receipt on public.eligibility_passes (receipt_id);
create index if not exists idx_eligibility_passes_nonprofit on public.eligibility_passes (nonprofit_id, status);
create index if not exists idx_case_messages_person_time on public.case_messages (person_id, occurred_at desc);
create index if not exists idx_case_messages_household on public.case_messages (household_id) where household_id is not null;
create index if not exists idx_case_messages_nonprofit_time on public.case_messages (nonprofit_id, occurred_at desc);
create unique index if not exists idx_case_checklist_items_once
  on public.case_checklist_items (enrollment_id, item_key) where deleted_at is null;
create index if not exists idx_case_checklist_items_person on public.case_checklist_items (person_id);
create index if not exists idx_case_checklist_items_nonprofit_status on public.case_checklist_items (nonprofit_id, status);
create index if not exists idx_assistance_requests_household on public.assistance_requests (household_id, status);
create index if not exists idx_assistance_requests_nonprofit_status on public.assistance_requests (nonprofit_id, status);
create index if not exists idx_assistance_requests_receipt on public.assistance_requests (receipt_id) where receipt_id is not null;
create index if not exists idx_assistance_requests_fund on public.assistance_requests (fund_id) where fund_id is not null;

-- ---------------------------------------------------------------------------
-- Grants. Born-open, so revoke everything, then grant only what the browser
-- path needs. Append-only tables get no UPDATE.
-- ---------------------------------------------------------------------------
revoke all on public.households, public.household_members, public.resident_consents,
  public.eligibility_receipts, public.eligibility_passes, public.case_messages,
  public.case_checklist_items, public.assistance_requests
  from anon, public, authenticated;

grant select, insert, update on public.households to authenticated;
grant select, insert, update on public.household_members to authenticated;
grant select, insert on public.resident_consents to authenticated;
grant update (revoked_at, revocation_reason) on public.resident_consents to authenticated;
grant select, insert, update on public.eligibility_receipts to authenticated;
grant select, insert on public.eligibility_passes to authenticated;
grant update (status, revoked_at, revocation_reason) on public.eligibility_passes to authenticated;
grant select, insert on public.case_messages to authenticated;
grant select, insert, update on public.case_checklist_items to authenticated;
grant select, insert, update on public.assistance_requests to authenticated;

grant all on public.households, public.household_members, public.resident_consents,
  public.eligibility_receipts, public.eligibility_passes, public.case_messages,
  public.case_checklist_items, public.assistance_requests
  to service_role;

-- ---------------------------------------------------------------------------
-- RLS. Default deny, every policy TO a named role.
-- ---------------------------------------------------------------------------
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.resident_consents enable row level security;
alter table public.eligibility_receipts enable row level security;
alter table public.eligibility_passes enable row level security;
alter table public.case_messages enable row level security;
alter table public.case_checklist_items enable row level security;
alter table public.assistance_requests enable row level security;

-- households
drop policy if exists households_select_visible on public.households;
create policy households_select_visible on public.households for select to authenticated
  using (deleted_at is null and public.household_visible(nonprofit_id, restricted, created_by, id));
drop policy if exists households_insert_member on public.households;
create policy households_insert_member on public.households for insert to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id) and created_by = auth.uid());
drop policy if exists households_update_editor on public.households;
create policy households_update_editor on public.households for update to authenticated
  using (_internal.can_edit_household(id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and _internal.can_edit_household(id));
drop policy if exists households_service_all on public.households;
create policy households_service_all on public.households for all to service_role using (true) with check (true);

-- household_members
drop policy if exists household_members_select_visible on public.household_members;
create policy household_members_select_visible on public.household_members for select to authenticated
  using (
    deleted_at is null
    and _internal.is_member_of_tenant(nonprofit_id)
    and public.can_see_household(household_id)
    and public.can_see_person(person_id)
  );
drop policy if exists household_members_insert_editor on public.household_members;
create policy household_members_insert_editor on public.household_members for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
    and _internal.can_edit_household(household_id)
    and public.can_see_person(person_id)
    and exists (select 1 from public.households h where h.id = household_id and h.nonprofit_id = household_members.nonprofit_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = household_members.nonprofit_id)
  );
drop policy if exists household_members_update_editor on public.household_members;
create policy household_members_update_editor on public.household_members for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and _internal.can_edit_household(household_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and _internal.can_edit_household(household_id));
drop policy if exists household_members_service_all on public.household_members;
create policy household_members_service_all on public.household_members for all to service_role using (true) with check (true);

-- resident_consents
drop policy if exists resident_consents_select_visible on public.resident_consents;
create policy resident_consents_select_visible on public.resident_consents for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists resident_consents_insert_member on public.resident_consents;
create policy resident_consents_insert_member on public.resident_consents for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and recorded_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = resident_consents.nonprofit_id)
  );
drop policy if exists resident_consents_revoke_visible on public.resident_consents;
create policy resident_consents_revoke_visible on public.resident_consents for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists resident_consents_service_all on public.resident_consents;
create policy resident_consents_service_all on public.resident_consents for all to service_role using (true) with check (true);

-- eligibility_receipts
drop policy if exists eligibility_receipts_select_visible on public.eligibility_receipts;
create policy eligibility_receipts_select_visible on public.eligibility_receipts for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists eligibility_receipts_insert_member on public.eligibility_receipts;
create policy eligibility_receipts_insert_member on public.eligibility_receipts for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
    and public.can_see_household(household_id)
    and exists (select 1 from public.households h where h.id = household_id and h.nonprofit_id = eligibility_receipts.nonprofit_id)
  );
drop policy if exists eligibility_receipts_update_visible on public.eligibility_receipts;
create policy eligibility_receipts_update_visible on public.eligibility_receipts for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists eligibility_receipts_service_all on public.eligibility_receipts;
create policy eligibility_receipts_service_all on public.eligibility_receipts for all to service_role using (true) with check (true);

-- eligibility_passes
drop policy if exists eligibility_passes_select_visible on public.eligibility_passes;
create policy eligibility_passes_select_visible on public.eligibility_passes for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists eligibility_passes_insert_approver on public.eligibility_passes;
create policy eligibility_passes_insert_approver on public.eligibility_passes for insert to authenticated
  with check (_internal.is_case_approver(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists eligibility_passes_revoke_visible on public.eligibility_passes;
create policy eligibility_passes_revoke_visible on public.eligibility_passes for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists eligibility_passes_service_all on public.eligibility_passes;
create policy eligibility_passes_service_all on public.eligibility_passes for all to service_role using (true) with check (true);

-- case_messages
drop policy if exists case_messages_select_visible on public.case_messages;
create policy case_messages_select_visible on public.case_messages for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_messages_insert_outbound on public.case_messages;
create policy case_messages_insert_outbound on public.case_messages for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and sent_by = auth.uid()
    and direction = 'outbound'
    and public.can_see_person(person_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = case_messages.nonprofit_id)
  );
drop policy if exists case_messages_service_all on public.case_messages;
create policy case_messages_service_all on public.case_messages for all to service_role using (true) with check (true);

-- case_checklist_items
drop policy if exists case_checklist_items_select_visible on public.case_checklist_items;
create policy case_checklist_items_select_visible on public.case_checklist_items for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_checklist_items_insert_member on public.case_checklist_items;
create policy case_checklist_items_insert_member on public.case_checklist_items for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (
      select 1 from public.program_enrollments e
      where e.id = enrollment_id
        and e.person_id = case_checklist_items.person_id
        and e.program_id = case_checklist_items.program_id
        and e.nonprofit_id = case_checklist_items.nonprofit_id
    )
  );
drop policy if exists case_checklist_items_update_visible on public.case_checklist_items;
create policy case_checklist_items_update_visible on public.case_checklist_items for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_checklist_items_service_all on public.case_checklist_items;
create policy case_checklist_items_service_all on public.case_checklist_items for all to service_role using (true) with check (true);

-- assistance_requests
drop policy if exists assistance_requests_select_visible on public.assistance_requests;
create policy assistance_requests_select_visible on public.assistance_requests for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists assistance_requests_insert_member on public.assistance_requests;
create policy assistance_requests_insert_member on public.assistance_requests for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and requested_by = auth.uid()
    and status in ('draft', 'submitted')
    and public.can_see_household(household_id)
    and exists (select 1 from public.households h where h.id = household_id and h.nonprofit_id = assistance_requests.nonprofit_id)
    and (fund_id is null or exists (select 1 from public.nonprofit_funds f where f.id = fund_id and f.nonprofit_id = assistance_requests.nonprofit_id))
  );
drop policy if exists assistance_requests_update_visible on public.assistance_requests;
create policy assistance_requests_update_visible on public.assistance_requests for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_household(household_id));
drop policy if exists assistance_requests_service_all on public.assistance_requests;
create policy assistance_requests_service_all on public.assistance_requests for all to service_role using (true) with check (true);

commit;
