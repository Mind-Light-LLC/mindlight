-- Jurisdiction profile spine plus the communication consent ledger.
--
-- Plan: .claude/plans/2026-07-29-jurisdiction-consent-spine. Risk tier RED
-- (new PII-adjacent tables, RLS on donor contact identity).
--
-- WHY, PART ONE: THE JURISDICTION COLUMNS
-- Until now the only thing the database knew about an organization's country was
-- nonprofits.country, whose own comment said "US = full Phil workspace; non-US =
-- read-only, coming soon". Every regulatory decision was therefore re-derived at
-- each call site from a literal comparison to 'US', which is how a 9-digit EIN
-- check ended up duplicated across roughly eight places and how Phil's system
-- prompt came to address every organization on earth by its "EIN".
--
-- These columns store the RESOLUTION, not the profile. Currency, identity mask,
-- filing instrument and grant sources stay derived from the registry in
-- _shared/jurisdiction at read time, so improving a country profile improves
-- every existing workspace instead of leaving a fleet of stale snapshots. What is
-- stored is only what must not drift: which jurisdiction the org was admitted
-- under, what tier it got, who holds the giving rail, which comms regime governed
-- it, and the profile version that decided all four.
--
-- NO BACKFILL. Existing rows keep NULL. The read path is
-- coalesce(jurisdiction_code, country, 'US'), so the current fleet (entirely US
-- registered) resolves correctly without a mass update. A deliberate backfill is
-- a separate, human-approved step.
--
-- WHY, PART TWO: THE CONSENT LEDGER
-- The platform sends email and SMS on behalf of nonprofits and has never had an
-- unsubscribe link, a suppression list, or inbound STOP capture. That is a live
-- CAN-SPAM gap for the organizations already on the platform, independent of any
-- international expansion. Opt-in regimes go further: CASL puts the burden of
-- PROOF on the sender, so consent has to be producible on request. A boolean
-- column cannot answer "prove it", which is the only question an enforcement
-- action asks. Hence an append-only ledger of events, with the current state as a
-- projection of it.
--
-- SUBJECT IDENTITY IS HASHED. Enforcement keys on subject_hash, a SHA-256 of the
-- recipient identity scoped to the organization. The suppression list therefore
-- contains no plaintext addresses at all: the platform's record of people who
-- asked to be left alone is not itself a mailing list. subject_email exists but
-- is nullable and is only ever written when the organization already knows the
-- address; the public unsubscribe path never populates it, because it only ever
-- receives the hash.
--
-- ADDITIVE / NET-NEW. Idempotent. No destructive alter.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Jurisdiction resolution on the organization row
-- ────────────────────────────────────────────────────────────────────────────

alter table public.nonprofits
  add column if not exists jurisdiction_code text,
  add column if not exists jurisdiction_tier text,
  add column if not exists giving_rail text,
  add column if not exists consent_regime text,
  add column if not exists jurisdiction_resolved_at timestamptz,
  add column if not exists jurisdiction_profile_version text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'nonprofits_jurisdiction_tier_check'
  ) then
    alter table public.nonprofits add constraint nonprofits_jurisdiction_tier_check
      check (jurisdiction_tier is null or jurisdiction_tier in (
        'full_operations', 'verified_giving', 'verified_workspace', 'attested_workspace'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'nonprofits_giving_rail_check'
  ) then
    alter table public.nonprofits add constraint nonprofits_giving_rail_check
      check (giving_rail is null or giving_rail in (
        'stripe_direct', 'partner_delegated', 'held'
      ));
  end if;
end $$;

create index if not exists idx_nonprofits_jurisdiction_code
  on public.nonprofits (jurisdiction_code);

comment on column public.nonprofits.jurisdiction_code is
  'ISO 3166-1 alpha-2 resolved at workspace creation. Read path is coalesce(jurisdiction_code, country, ''US''); NULL means this row predates the spine.';
comment on column public.nonprofits.jurisdiction_tier is
  'Effective coverage tier at resolution time, not the declared tier. Downgraded when the country registry adapter is not wired.';
comment on column public.nonprofits.giving_rail is
  'Who takes the gift. stripe_direct = we are merchant of record; partner_delegated = a local partner receives and receipts (e.g. Canada); held = no rail enabled.';
comment on column public.nonprofits.consent_regime is
  'The statute governing outbound messaging for this org (us_can_spam, ca_casl, uk_gdpr_pecr, eu_gdpr, au_spam_act, unresearched). Drives the consent decision engine.';
comment on column public.nonprofits.jurisdiction_profile_version is
  'Version of the jurisdiction registry that produced this resolution, so a stored decision is auditable against the rules that made it.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. communication_consent: the append-only evidentiary ledger
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.communication_consent (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,

  channel text not null check (channel in ('email', 'sms')),

  -- SHA-256 of the recipient identity, scoped to nonprofit_id + channel. This is
  -- the enforcement key. Scoping by org is what stops the hash becoming a
  -- cross-organization identifier for the same person.
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),

  -- Plaintext, ONLY when the organization already holds the address. Never
  -- written by the public unsubscribe path, which receives no plaintext.
  subject_email text,

  state text not null check (state in ('express', 'implied', 'unknown', 'withdrawn')),

  -- How consent was obtained. Under an opt-in regime this text IS the proof, so
  -- it is required whenever the state claims consent.
  basis text,
  source text not null check (source in (
    'donation', 'signup_form', 'event_registration', 'import',
    'manual_attestation', 'unsubscribe_link', 'inbound_stop', 'admin_action'
  )),

  -- Which statutory clock applies to an implied consent. CASL: 24 months from a
  -- transaction, 6 months from an inquiry.
  implied_from text check (implied_from is null or implied_from in ('transaction', 'inquiry')),
  established_at timestamptz,
  withdrawn_at timestamptz,

  -- The regime in force when the event was recorded, so a later change of
  -- jurisdiction cannot retroactively reinterpret an old consent.
  jurisdiction_code text,
  consent_regime text,

  evidence jsonb not null default '{}'::jsonb,
  recorded_by uuid references auth.users(id) on delete set null,

  created_at timestamptz not null default now(),
  -- Present for the row contract (uniform RLS / audit / warehouse CDC). Neither
  -- is ever moved off its default on this table: RLS grants members insert and
  -- select only, so an appended consent event cannot be edited or soft-deleted.
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- A claim of consent with no basis is not producible on request, so it is not
  -- consent. Enforced rather than documented.
  constraint communication_consent_basis_required
    check (state not in ('express', 'implied') or (basis is not null and length(btrim(basis)) > 0)),
  constraint communication_consent_implied_dated
    check (state <> 'implied' or (implied_from is not null and established_at is not null))
);

create index if not exists idx_communication_consent_lookup
  on public.communication_consent (nonprofit_id, channel, subject_hash, created_at desc);

comment on table public.communication_consent is
  'Append-only consent event ledger. Current state is the most recent row per (nonprofit_id, channel, subject_hash). Append-only is enforced by RLS: members may insert and select, never update or delete.';

-- ────────────────────────────────────────────────────────────────────────────
-- 3. communication_suppression: the fast-path denylist
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.communication_suppression (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,

  channel text not null check (channel in ('email', 'sms')),
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),

  reason text not null,
  source text not null check (source in ('unsubscribe_link', 'inbound_stop', 'admin_action', 'bounce', 'complaint')),

  -- created_at IS the suppression instant; there is no separate suppressed_at,
  -- because a row in this table means exactly one thing.
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Soft delete is how a suppression is lifted, and it is service-role only:
  -- re-subscribing someone requires a fresh consent event, never the quiet
  -- removal of their withdrawal.
  deleted_at timestamptz,

  unique (nonprofit_id, channel, subject_hash)
);

-- The send path checks live suppressions only.
create index if not exists idx_communication_suppression_live
  on public.communication_suppression (nonprofit_id, channel, subject_hash)
  where deleted_at is null;

comment on table public.communication_suppression is
  'Materialized denylist checked on every commercial send. Derived from the consent ledger but kept separate so the send path fails closed on one indexed lookup even when the ledger read fails. Holds no plaintext addresses.';

-- ────────────────────────────────────────────────────────────────────────────
-- 4. RLS. Default deny; append-only for the ledger.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.communication_consent    enable row level security;
alter table public.communication_suppression enable row level security;

-- Ledger: members read and append. NO update or delete policy exists, so those
-- are denied by default. That is what makes the ledger evidentiary rather than
-- editable.
drop policy if exists communication_consent_org_read on public.communication_consent;
create policy communication_consent_org_read on public.communication_consent
  for select using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists communication_consent_org_append on public.communication_consent;
create policy communication_consent_org_append on public.communication_consent
  for insert with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists communication_consent_service_all on public.communication_consent;
create policy communication_consent_service_all on public.communication_consent
  for all to service_role using (true) with check (true);

-- Suppression: members read and add. Removing a suppression is deliberately NOT
-- a member operation; re-subscribing someone requires a fresh consent event, not
-- the deletion of their withdrawal.
drop policy if exists communication_suppression_org_read on public.communication_suppression;
create policy communication_suppression_org_read on public.communication_suppression
  for select using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists communication_suppression_org_append on public.communication_suppression;
create policy communication_suppression_org_append on public.communication_suppression
  for insert with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists communication_suppression_service_all on public.communication_suppression;
create policy communication_suppression_service_all on public.communication_suppression
  for all to service_role using (true) with check (true);

commit;
