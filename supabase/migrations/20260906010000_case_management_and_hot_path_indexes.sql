-- 20260906010000_case_management_and_hot_path_indexes.sql
--
-- WHY THIS EXISTS.
-- 1. Covering indexes for unindexed foreign keys identified on the newly landed
--    case-management spine (20260905191223_case_management_spine.sql) before any
--    rows land. Without covering indexes, joins and cascade operations perform
--    full sequential scans.
-- 2. Covering indexes for 6 unindexed foreign keys on public.outbound_messages
--    (donation_id, crm_contact_id, profile_id, signup_id, created_by, approved_by).
-- 3. High sequential scan relief for hot tables measured on live production:
--    - public.nonprofits: 212,918 seq scans on 630 rows.
--    - public.phil_sessions: 3,054 seq scans vs 236 index scans on 2,191 rows.
--
-- At current row counts these build in milliseconds; guarded by IF NOT EXISTS.

begin;

-- ---------------------------------------------------------------------------
-- 1. Case-management spine covering indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_people_created_by
  on public.people (created_by);

create index if not exists idx_program_enrollments_created_by
  on public.program_enrollments (created_by);

create index if not exists idx_program_enrollments_referred_from
  on public.program_enrollments (referred_from_enrollment_id);

create index if not exists idx_service_events_recorded_by
  on public.service_events (recorded_by);

create index if not exists idx_service_events_source_proposal_id
  on public.service_events (source_proposal_id);

-- ---------------------------------------------------------------------------
-- 2. Outbound messages foreign key covering indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_outbound_messages_donation_id
  on public.outbound_messages (donation_id);

create index if not exists idx_outbound_messages_crm_contact_id
  on public.outbound_messages (crm_contact_id);

create index if not exists idx_outbound_messages_profile_id
  on public.outbound_messages (profile_id);

create index if not exists idx_outbound_messages_signup_id
  on public.outbound_messages (signup_id);

create index if not exists idx_outbound_messages_created_by
  on public.outbound_messages (created_by);

create index if not exists idx_outbound_messages_approved_by
  on public.outbound_messages (approved_by);

-- ---------------------------------------------------------------------------
-- 3. Production scan hotspot relief
-- ---------------------------------------------------------------------------

create index if not exists idx_nonprofits_slug
  on public.nonprofits (slug);

create index if not exists idx_nonprofits_ein_active
  on public.nonprofits (ein)
  where status = 'active';

create index if not exists idx_phil_sessions_nonprofit_updated
  on public.phil_sessions (nonprofit_id, updated_at desc);

commit;
