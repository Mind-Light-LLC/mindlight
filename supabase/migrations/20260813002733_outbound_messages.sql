-- outbound_messages: the data spine for the outbound approval card.
-- Collaboration fabric Phase 1, slice 1 of 4. Narrative: docs/product/COLLABORATION_FABRIC.md
-- (decided 2026-08-12). Spec and live-DB attestation:
-- .claude/plans/2026-08-12-outbound-approval-spine/ (live probe 2026-08-13T00:21:36Z).
--
-- ESCALATION SUMMARY FOR THE BATCH-LAND READ (red-tier: donor-adjacent PII).
-- subject, body, and provenance can embed donor names and gift facts, so this
-- table ships maximally closed:
--   * RLS on at birth; exactly ONE policy, FOR SELECT to authenticated, scoped
--     to ACTIVE nonprofit_team membership. The status = 'active' test is
--     deliberate and STRICTER than the volunteer_signups precedent (which has
--     no status filter): live nonprofit_team carries 35 pending auto-rostered
--     rows against 9 active, and a pending roster entry must not read
--     outbound drafts.
--   * Zero client write path. New tables are born granting the full verb set
--     (arwdDxtm: INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES,
--     TRIGGER, MAINTAIN) to anon AND authenticated (pg_default_acl, verified
--     live). REVOKE ALL strips both roles, then SELECT alone is granted back
--     to authenticated. TRUNCATE is never RLS-subject, so the revoke is the
--     only control on that verb. anon ends with no grant and no policy.
--   * service_role keeps its born grants (BYPASSRLS verified live). Writes
--     arrive only via Edge functions in slice 3, and even those are bounded
--     by the CHECK constraints below (constraints bind service_role too): a
--     row cannot be approved, sent, or failed without a named human stamp.
--   * No new function is created. updated_at uses the live generic helper
--     public.update_updated_at_column() (attested verified true), so no
--     born-public EXECUTE surface is added by this migration.
-- Additive only: one table, two indexes, one trigger, one policy. Nothing
-- dropped, nothing altered, no data exists at apply time.
--
-- Row contract (docs/engineering/DATA_CONTRACT.md): id, tenant_id, created_at,
-- updated_at, deleted_at, plus recommended source_system and source_record_id.
-- tenant_id is text generated from nonprofit_id, the consent-spine idiom
-- (20260729183000); the uuid platform key is phase 2 of the data-contract
-- migration plan. Soft delete is deleted_at (null = live); reads filter it in
-- the @api domain, and history is preserved for audit.
--
-- FK targets verified live at preflight: nonprofits.id is text; donations.id,
-- crm_contacts.id, profiles.id, and volunteer_signups.id are uuid.
-- volunteer_signups is LIVE on prod (not only on disk), so signup_id carries
-- no apply-order hazard.

create table if not exists public.outbound_messages (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  kind text not null constraint outbound_messages_kind_check
    check (kind in ('donor_thank_you', 'donor_update', 'volunteer_confirmation')),
  donation_id uuid references public.donations(id) on delete set null,
  crm_contact_id uuid references public.crm_contacts(id) on delete set null,
  profile_id uuid references public.profiles(id) on delete set null,
  signup_id uuid references public.volunteer_signups(id) on delete set null,
  subject text not null,
  body text not null,
  provenance jsonb not null default '{}'::jsonb,
  status text not null default 'drafted' constraint outbound_messages_status_check
    check (status in ('drafted', 'staged', 'approved', 'sent', 'failed', 'cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  constraint outbound_messages_approval_stamped check (
    status not in ('approved', 'sent', 'failed')
    or (approved_by is not null and approved_at is not null)
  ),
  constraint outbound_messages_sent_stamped check (
    status <> 'sent' or sent_at is not null
  )
);

comment on table public.outbound_messages is
  'Outward communications (donor thank-yous, donor updates, volunteer confirmations) moving through the approval lifecycle: drafted, staged, approved, sent, failed, cancelled. Writes are service-role Edge only by design: browser roles hold no write grant and no write policy, so restoring a client write path needs BOTH a grant and a policy. created_by null means machine-drafted; a staff draft gets its profile id stamped server-side by the slice 3 write path, never by the client.';

comment on column public.outbound_messages.provenance is
  'Which rows grounded the draft. The snapshot survives deletion of linked refs (all recipient FKs are on delete set null). Interior shape is the slice 3 contract.';

comment on column public.outbound_messages.tenant_id is
  'Row-contract tenant key, generated from nonprofit_id (the consent-spine idiom, 20260729183000). Text today; the uuid platform key is phase 2 of the data-contract migration plan.';

comment on column public.outbound_messages.deleted_at is
  'Soft delete; null = live. Reads filter this in the @api domain. History preserved: no hard deletes except org teardown cascade.';

-- Indexes serve live rows only (the list view and the pending-approval
-- queue); soft-deleted history stays out of both.
create index if not exists idx_outbound_messages_org_created
  on public.outbound_messages (nonprofit_id, created_at desc)
  where deleted_at is null;

create index if not exists idx_outbound_messages_org_status
  on public.outbound_messages (nonprofit_id, status)
  where deleted_at is null;

-- updated_at via the live generic helper; no new function in this migration.
drop trigger if exists outbound_messages_touch_updated_at on public.outbound_messages;
create trigger outbound_messages_touch_updated_at
  before update on public.outbound_messages
  for each row execute function public.update_updated_at_column();

-- RLS and grants. Order matters: enable, strip the born grants from BOTH
-- browser roles, then grant back exactly the read path.
alter table public.outbound_messages enable row level security;

revoke all on table public.outbound_messages from anon;
revoke all on table public.outbound_messages from authenticated;

grant select on table public.outbound_messages to authenticated;

-- One policy, one verb (no FOR ALL: the SEC-01 shape stays absent). The
-- predicate is the volunteer_signups_select_org shape (read verbatim from
-- pg_policies at preflight) plus the active-status test. (SELECT auth.uid())
-- is the initplan form. No live helper expresses plain active membership
-- (user_has_capability additionally demands a capability or elevated role;
-- check_nonprofit_access scores the default role staff at 0), and a new
-- helper would be born EXECUTE-granted to PUBLIC, so inline wins.
drop policy if exists outbound_messages_select_org on public.outbound_messages;
create policy outbound_messages_select_org
  on public.outbound_messages
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );
