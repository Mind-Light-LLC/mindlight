-- 20260805143842_design_partner_applications.sql
--
-- Allocated by: npm run migrations:new -- design_partner_applications
--
-- Design partner applications: the front door for organisations that want to
-- co-design the platform rather than adopt it off the shelf. This is an
-- APPLICATION, not a signup. The qualification bands exist so an application can
-- be triaged without a call, and primary_challenge exists because the trigger
-- event in the applicant's own words is the most useful thing a first
-- conversation can start from.
--
-- Security shape is copied deliberately from public.waitlist_signups: write-only
-- from the public browser client (anyone may apply), NO anon SELECT policy, so
-- the browser can never read the applicant list back. Reads and triage are
-- admin-only via public.is_admin(). Do NOT chain .select() onto the anon insert.
--
-- Per-verb policies on purpose, never FOR ALL (SEC-01): the table carries
-- applicant contact details, so anon holds INSERT and nothing else.
--
-- Additive only. No drop, no destructive alter, no backfill.
--
-- Row contract: id / created_at / updated_at / deleted_at are present. tenant_id
-- is absent BY CONSTRUCTION and allowlisted in row_contract_allowlist.json: an
-- applicant is a prospect, not a tenant, and no organisation owns the row at the
-- time it is written. Same reasoning already accepted for waitlist_signups.

create table if not exists public.design_partner_applications (
  id uuid primary key default gen_random_uuid(),

  -- Who is asking
  full_name text not null,
  email text not null,
  title text,
  organization_name text not null,
  organization_website text,

  -- Qualification. Bands rather than free numbers so applications sort without a
  -- call. Stored as text with check constraints rather than enums so a band can
  -- move without a type migration.
  annual_budget_band text,
  development_team_band text,
  systems_of_record text[],

  -- The substance. primary_challenge is the field this whole form exists for.
  primary_challenge text,
  desired_outcome text,
  timeline text,
  decision_path text,
  notes text,

  -- Triage
  status text not null default 'new',
  source text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,

  constraint design_partner_applications_status_check
    check (status in ('new', 'reviewing', 'conversation', 'accepted', 'declined', 'withdrawn')),
  constraint design_partner_applications_budget_band_check
    check (
      annual_budget_band is null
      or annual_budget_band in (
        'under_1m', '1m_5m', '5m_25m', '25m_100m', 'over_100m', 'prefer_not_to_say'
      )
    ),
  constraint design_partner_applications_team_band_check
    check (
      development_team_band is null
      or development_team_band in ('1_2', '3_5', '6_15', '16_40', 'over_40')
    ),
  constraint design_partner_applications_timeline_check
    check (
      timeline is null
      or timeline in ('now', 'this_quarter', 'this_year', 'exploring')
    )
);

create index if not exists idx_design_partner_applications_created_at
  on public.design_partner_applications (created_at desc);

create index if not exists idx_design_partner_applications_status
  on public.design_partner_applications (status)
  where deleted_at is null;

alter table public.design_partner_applications enable row level security;

-- Insert: anyone (anon or authenticated) may apply. The shape guards keep a row
-- sane and bound every free-text field so the table cannot be used as storage.
create policy "Anyone can apply to be a design partner"
  on public.design_partner_applications
  for insert
  to anon, authenticated
  with check (
    full_name is not null
    and char_length(full_name) between 1 and 200
    and email is not null
    and char_length(email) between 3 and 320
    and organization_name is not null
    and char_length(organization_name) between 1 and 300
    and (title is null or char_length(title) <= 200)
    and (organization_website is null or char_length(organization_website) <= 500)
    and (primary_challenge is null or char_length(primary_challenge) <= 4000)
    and (desired_outcome is null or char_length(desired_outcome) <= 4000)
    and (decision_path is null or char_length(decision_path) <= 2000)
    and (notes is null or char_length(notes) <= 4000)
    and (source is null or char_length(source) <= 100)
    and (systems_of_record is null or array_length(systems_of_record, 1) <= 20)
    -- An applicant may never open a row in a triaged state, or pre-deleted.
    and status = 'new'
    and deleted_at is null
  );

-- Read: admins only. There is deliberately no anon policy and no broad
-- authenticated policy, so the applicant list is unreadable from the browser.
create policy "Admins can read design partner applications"
  on public.design_partner_applications
  for select
  to authenticated
  using (public.is_admin());

-- Update: admins only, for triage. Both USING and WITH CHECK are guarded so an
-- admin check cannot be escaped by rewriting the row.
create policy "Admins can triage design partner applications"
  on public.design_partner_applications
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Keep updated_at honest on triage writes.
create or replace function public.touch_design_partner_applications_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_design_partner_applications_updated_at
  on public.design_partner_applications;

create trigger trg_design_partner_applications_updated_at
  before update on public.design_partner_applications
  for each row
  execute function public.touch_design_partner_applications_updated_at();

-- Table privileges. RLS still gates rows; these grant the bare verbs the
-- policies above rely on. anon gets INSERT and nothing else (SEC-06).
grant insert on public.design_partner_applications to anon, authenticated;
grant select, update on public.design_partner_applications to authenticated;

comment on table public.design_partner_applications is
  'Applications to the design partner program. Anon may INSERT only; reads and triage are admin-gated via public.is_admin().';
comment on column public.design_partner_applications.primary_challenge is
  'The trigger event in the applicant''s own words. The most useful column in this table.';
