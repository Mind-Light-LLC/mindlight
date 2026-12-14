-- Donor segments: persisted, org-scoped donor segment definitions for the donor
-- workspace segment builder (src/features/donors/DonorSegmentBuilder).
--
-- Why this exists
--   The segment builder lets a nonprofit compose a reusable donor segment from a
--   set of filter criteria (giving amount range, gift count, recency, affinity
--   tier, source, ...). Phase 1 shipped the builder UI, but a saved segment lived
--   only in React state, so it vanished on refresh and was invisible to teammates.
--   This migration adds the one net-new table that persists a segment per org:
--   one row per named segment, with the filter criteria stored as an opaque jsonb
--   payload. The definition shape is owned and validated by the client segment
--   builder (src/features/donors/donor-segment-builder), not by this table, so a
--   new filter never needs a new migration.
--
-- What each column does
--   - nonprofit_id   Org scope. Drives RLS via nonprofit_team membership.
--   - name           Human label the org gave the segment.
--   - definition     The filter criteria as jsonb (amountRange, giftCountRange,
--                    recencyDays, sources, affinityTiers, ...). Its shape is owned
--                    by the segment builder, validated in the client, not here.
--                    Defaults to an empty object.
--   - created_by     auth.uid() of the creator. Pinned to self by the insert
--                    policy so a teammate cannot forge authorship.
--   - created_at     Set on insert.
--   - updated_at     Maintained by the set_updated_at trigger below.
--
-- RLS
--   Default deny, RLS on, authenticated only, no anon path. All four policies
--   scope by nonprofit_team membership, the same membership check crm_contacts,
--   donations, and program_surface_records use. The insert policy additionally
--   pins created_by to auth.uid(). No policy body uses SECURITY DEFINER. This
--   table holds no donor PII (only filter criteria + a label), but is scoped
--   exactly like the donor PII tables so segment reads never leak across orgs.
--
-- Triggers
--   set_donor_segments_updated_at uses public.update_updated_at_column() (baseline
--   helper) the same way donor_profiles, integration_connectors, and the program
--   tables maintain updated_at. tr_audit_donor_segments uses public.fn_audit_log()
--   the same way the donor-domain tables (crm_contacts, donations) record an audit
--   trail; fn_audit_log() reads nonprofit_id dynamically, so donor_segments (which
--   has nonprofit_id) is logged with no special-casing.
--
-- Idempotency
--   create table / index use IF NOT EXISTS. Postgres has no IF NOT EXISTS for
--   CREATE POLICY or CREATE TRIGGER, so those are preceded by DROP ... IF EXISTS
--   to keep the migration re-runnable.

create table if not exists public.donor_segments (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  name text not null,
  definition jsonb not null default '{}'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_donor_segments_nonprofit
  on public.donor_segments (nonprofit_id);

alter table public.donor_segments enable row level security;

drop policy if exists "Team can read donor segments" on public.donor_segments;
create policy "Team can read donor segments"
  on public.donor_segments for select to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can create donor segments" on public.donor_segments;
create policy "Team can create donor segments"
  on public.donor_segments for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid())
  );

drop policy if exists "Team can update donor segments" on public.donor_segments;
create policy "Team can update donor segments"
  on public.donor_segments for update to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()))
  with check (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can delete donor segments" on public.donor_segments;
create policy "Team can delete donor segments"
  on public.donor_segments for delete to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop trigger if exists set_donor_segments_updated_at on public.donor_segments;
create trigger set_donor_segments_updated_at
  before update on public.donor_segments
  for each row execute function public.update_updated_at_column();

drop trigger if exists tr_audit_donor_segments on public.donor_segments;
create trigger tr_audit_donor_segments
  after insert or update or delete on public.donor_segments
  for each row execute function public.fn_audit_log();

-- end of migration: donor_segments
