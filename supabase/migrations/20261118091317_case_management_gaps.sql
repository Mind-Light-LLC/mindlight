-- 20261118091317_case_management_gaps.sql
--
-- Allocated by: npm run migrations:new -- case_management_gaps
--
-- Case management gaps found by the wave 3 Cases screens and the Phil texting
-- cells (D-2026-11-17b). Builds on 20261118074855_case_management_core.sql and
-- the people and program_enrollments spine. Reuses what already exists:
--
--   internal referral  program_enrollments.status = 'referred' with
--                      referred_from_enrollment_id (ProgramCaseSheet.tsx).
--                      case_referrals adds the tracked status and partner
--                      agencies on top; an internal referral points at the
--                      enrollment it created.
--   waitlist           program_enrollments.status = 'waitlisted'. Adds the
--                      rank and when the person joined it; placing is the
--                      existing move to status 'active'.
--   last activity      derived from case_messages.occurred_at and
--                      service_events.occurred_at, not stored.
--
-- Adds columns (all nullable or defaulted, no backfill):
--   program_enrollments  priority, next_due_on, recertify_on, waitlist_rank,
--                        waitlisted_at
--   households           case_manager_profile_id (also grants the confidential
--                        read and edit rights a caseworker has)
--   people               preferred_language
--   case_messages        read_at, read_by
-- Adds tables:
--   case_notes             notes signed and locked, addenda as rows pointing at
--                          the signed note, provenance for drafted notes.
--   case_referrals         referrals to programs and partner agencies.
--   program_income_limits  percent of AMI or the poverty line by household
--                          size, with how long a proof stays valid.
--   document_requests      a document asked of a resident, its status, and the
--                          hash of a one-time link token (never the token).
--
-- Database rules
--   1. A signed note is frozen; changes are addenda. Signing stamps
--      signed_by = auth.uid() and signed_at = now(). A note drafted by Phil or
--      from a voice memo must name its source and stays a draft until a
--      person signs it.
--   2. A referral to a partner agency needs an unrevoked release of
--      information consent for that person.
--   3. Income limits are written only by leadership.
--
-- Additive only. RLS on every new table. Every policy names its role.

begin;

-- ---------------------------------------------------------------------------
-- Columns on existing tables
-- ---------------------------------------------------------------------------
alter table public.program_enrollments
  add column if not exists priority text not null default 'normal',
  add column if not exists next_due_on date,
  add column if not exists recertify_on date,
  add column if not exists waitlist_rank integer,
  add column if not exists waitlisted_at timestamptz;
alter table public.program_enrollments
  drop constraint if exists program_enrollments_priority_check,
  add constraint program_enrollments_priority_check
    check (priority in ('low', 'normal', 'high', 'urgent'));
alter table public.program_enrollments
  drop constraint if exists program_enrollments_waitlist_rank_check,
  add constraint program_enrollments_waitlist_rank_check
    check (waitlist_rank is null or waitlist_rank > 0);
create index if not exists idx_program_enrollments_waitlist
  on public.program_enrollments (program_id, waitlist_rank) where status = 'waitlisted';
create index if not exists idx_program_enrollments_next_due
  on public.program_enrollments (nonprofit_id, next_due_on) where next_due_on is not null;
comment on column public.program_enrollments.priority is 'Case priority: low, normal, high or urgent.';
comment on column public.program_enrollments.waitlist_rank is
  'Position on the program waitlist while status = waitlisted (1 is next). Placing is the move to status active.';

alter table public.households
  add column if not exists case_manager_profile_id uuid references auth.users(id) on delete set null;
create index if not exists idx_households_case_manager
  on public.households (case_manager_profile_id) where case_manager_profile_id is not null;
comment on column public.households.case_manager_profile_id is
  'The staff member who manages this household. Drives "My cases" and grants the caseworker read and edit rights on a confidential household.';

alter table public.people
  add column if not exists preferred_language text;
alter table public.people
  drop constraint if exists people_preferred_language_check,
  add constraint people_preferred_language_check
    check (preferred_language is null or preferred_language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');
comment on column public.people.preferred_language is 'BCP 47 language tag the resident prefers, for example en or es.';

alter table public.case_messages
  add column if not exists read_at timestamptz,
  add column if not exists read_by uuid references auth.users(id) on delete set null;
create index if not exists idx_case_messages_unread
  on public.case_messages (nonprofit_id, occurred_at desc) where direction = 'inbound' and read_at is null;
grant update (read_at, read_by) on public.case_messages to authenticated;
drop policy if exists case_messages_mark_read on public.case_messages;
create policy case_messages_mark_read on public.case_messages for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));

-- The household case manager counts as a caseworker of the household.
create or replace function _internal.household_assigned(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.households h
    where h.id = p_household_id and h.case_manager_profile_id = auth.uid()
  )
  or exists (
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

-- ---------------------------------------------------------------------------
-- case_notes
-- ---------------------------------------------------------------------------
create table if not exists public.case_notes (
  id                    uuid primary key default gen_random_uuid(),
  nonprofit_id          text not null references public.nonprofits(id) on delete cascade,
  tenant_id             text not null generated always as (nonprofit_id) stored,
  person_id             uuid not null references public.people(id) on delete cascade,
  enrollment_id         uuid references public.program_enrollments(id) on delete set null,
  household_id          uuid references public.households(id) on delete set null,
  addendum_of           uuid references public.case_notes(id) on delete restrict,
  body                  text not null check (length(btrim(body)) > 0),
  status                text not null default 'draft' check (status in ('draft', 'signed')),
  source                text not null default 'staff' check (source in ('staff', 'voice_memo', 'phil_draft')),
  source_model          text,
  source_transcript_ref text,
  signed_by             uuid references auth.users(id) on delete set null,
  signed_at             timestamptz,
  created_by            uuid references auth.users(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  constraint case_notes_signed_complete check ((status = 'signed') = (signed_by is not null and signed_at is not null)),
  constraint case_notes_drafted_provenance check (source = 'staff' or source_model is not null or source_transcript_ref is not null),
  constraint case_notes_addendum_not_self check (addendum_of is null or addendum_of <> id)
);
comment on table public.case_notes is
  'Case notes. A draft may be edited; signing stamps signed_by and signed_at and freezes the note. Corrections are addenda: new rows whose addendum_of names a signed note. Notes drafted by Phil or from a voice memo carry their source and stay drafts until a person signs.';

-- ---------------------------------------------------------------------------
-- case_referrals
-- ---------------------------------------------------------------------------
create table if not exists public.case_referrals (
  id                   uuid primary key default gen_random_uuid(),
  nonprofit_id         text not null references public.nonprofits(id) on delete cascade,
  tenant_id            text not null generated always as (nonprofit_id) stored,
  person_id            uuid not null references public.people(id) on delete cascade,
  household_id         uuid references public.households(id) on delete set null,
  source_enrollment_id uuid references public.program_enrollments(id) on delete set null,
  target_kind          text not null check (target_kind in ('program', 'partner_agency')),
  target_program_id    uuid references public.nonprofit_programs(id) on delete set null,
  target_enrollment_id uuid references public.program_enrollments(id) on delete set null,
  partner_name         text,
  partner_contact      text,
  consent_id           uuid references public.resident_consents(id) on delete restrict,
  status               text not null default 'sent'
                         check (status in ('sent', 'accepted', 'declined', 'enrolled', 'withdrawn')),
  reason               text,
  sent_by              uuid references auth.users(id) on delete set null,
  sent_at              timestamptz not null default now(),
  responded_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  constraint case_referrals_target_named check (
    (target_kind = 'program' and target_program_id is not null)
    or (target_kind = 'partner_agency' and partner_name is not null and length(btrim(partner_name)) > 0)
  ),
  constraint case_referrals_partner_consent check (target_kind = 'program' or consent_id is not null),
  constraint case_referrals_enrolled_target check (status <> 'enrolled' or target_kind = 'partner_agency' or target_enrollment_id is not null)
);
comment on table public.case_referrals is
  'A referral and its status (sent, accepted, declined, enrolled, withdrawn). An internal referral also creates the program_enrollments row with status referred and points at it; a partner referral needs an unrevoked release of information consent.';

-- ---------------------------------------------------------------------------
-- program_income_limits
-- ---------------------------------------------------------------------------
create table if not exists public.program_income_limits (
  id                  uuid primary key default gen_random_uuid(),
  nonprofit_id        text not null references public.nonprofits(id) on delete cascade,
  tenant_id           text not null generated always as (nonprofit_id) stored,
  program_id          uuid not null references public.nonprofit_programs(id) on delete cascade,
  income_basis        text not null check (income_basis in ('ami', 'fpl')),
  max_percent         numeric(6, 2) not null check (max_percent > 0 and max_percent <= 1000),
  household_size      integer check (household_size is null or household_size between 1 and 30),
  annual_limit_cents  bigint check (annual_limit_cents is null or annual_limit_cents > 0),
  area_label          text,
  proof_valid_days    integer not null default 365 check (proof_valid_days between 1 and 1095),
  source_label        text,
  effective_from      date not null default current_date,
  effective_to        date,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  constraint program_income_limits_window check (effective_to is null or effective_to >= effective_from)
);
comment on table public.program_income_limits is
  'A program income limit: the highest percent of AMI or the federal poverty line it serves, optionally per household size with the dollar limit for that size, and how many days a proof stays valid. Read by the screener and the eligibility band rule. Program configuration, not resident data.';

-- ---------------------------------------------------------------------------
-- document_requests
-- ---------------------------------------------------------------------------
create table if not exists public.document_requests (
  id                uuid primary key default gen_random_uuid(),
  nonprofit_id      text not null references public.nonprofits(id) on delete cascade,
  tenant_id         text not null generated always as (nonprofit_id) stored,
  person_id         uuid not null references public.people(id) on delete cascade,
  household_id      uuid references public.households(id) on delete set null,
  enrollment_id     uuid references public.program_enrollments(id) on delete set null,
  checklist_item_id uuid references public.case_checklist_items(id) on delete set null,
  document_kind     text not null check (document_kind ~ '^[a-z][a-z0-9_]{0,63}$'),
  label             text not null check (length(btrim(label)) > 0),
  status            text not null default 'requested'
                      check (status in ('requested', 'received', 'accepted', 'rejected', 'cancelled')),
  link_token_sha256 text check (link_token_sha256 is null or link_token_sha256 ~ '^[0-9a-f]{64}$'),
  link_expires_at   timestamptz,
  storage_path      text,
  requested_by      uuid references auth.users(id) on delete set null,
  requested_at      timestamptz not null default now(),
  received_at       timestamptz,
  decided_by        uuid references auth.users(id) on delete set null,
  decided_at        timestamptz,
  decision_reason   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint document_requests_received_dated check (status in ('requested', 'cancelled') or received_at is not null),
  constraint document_requests_link_pair check ((link_token_sha256 is null) = (link_expires_at is null))
);
comment on table public.document_requests is
  'A document asked of a resident: kind, status, and a one-time upload link stored only as the sha256 of its token with an expiry. The file lives in storage at storage_path. A checklist row may track it.';

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------
create or replace function _internal.case_notes_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'signed' then
    raise exception 'case_notes: a signed note is locked; add an addendum' using errcode = 'check_violation';
  end if;
  if new.addendum_of is not null and not exists (
    select 1 from public.case_notes n
    where n.id = new.addendum_of and n.status = 'signed' and n.person_id = new.person_id
      and n.nonprofit_id = new.nonprofit_id
  ) then
    raise exception 'case_notes: an addendum must point at a signed note for the same person' using errcode = 'check_violation';
  end if;
  if new.status = 'signed' then
    if auth.uid() is not null then
      new.signed_by := auth.uid();
    end if;
    new.signed_at := now();
  end if;
  return new;
end;
$$;
revoke all on function _internal.case_notes_guard() from public;
revoke all on function _internal.case_notes_guard() from anon;

create or replace function _internal.case_referrals_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_kind = 'partner_agency' and not exists (
    select 1 from public.resident_consents c
    where c.id = new.consent_id
      and c.person_id = new.person_id
      and c.nonprofit_id = new.nonprofit_id
      and c.consent_kind = 'release_of_information'
      and c.revoked_at is null
      and c.deleted_at is null
      and (c.expires_at is null or c.expires_at > now())
  ) then
    raise exception 'case_referrals: a partner referral needs a current release of information for this person' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status <> 'sent' then
    new.responded_at := coalesce(new.responded_at, now());
  end if;
  return new;
end;
$$;
revoke all on function _internal.case_referrals_guard() from public;
revoke all on function _internal.case_referrals_guard() from anon;

drop trigger if exists case_notes_guard on public.case_notes;
create trigger case_notes_guard before insert or update on public.case_notes
  for each row execute function _internal.case_notes_guard();
drop trigger if exists case_referrals_guard on public.case_referrals;
create trigger case_referrals_guard before insert or update on public.case_referrals
  for each row execute function _internal.case_referrals_guard();

drop trigger if exists set_case_notes_updated_at on public.case_notes;
create trigger set_case_notes_updated_at before update on public.case_notes
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_case_referrals_updated_at on public.case_referrals;
create trigger set_case_referrals_updated_at before update on public.case_referrals
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_program_income_limits_updated_at on public.program_income_limits;
create trigger set_program_income_limits_updated_at before update on public.program_income_limits
  for each row execute function public.update_updated_at_column();
drop trigger if exists set_document_requests_updated_at on public.document_requests;
create trigger set_document_requests_updated_at before update on public.document_requests
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_case_notes_person_time on public.case_notes (person_id, created_at desc);
create index if not exists idx_case_notes_enrollment on public.case_notes (enrollment_id) where enrollment_id is not null;
create index if not exists idx_case_notes_addendum on public.case_notes (addendum_of) where addendum_of is not null;
create index if not exists idx_case_referrals_person on public.case_referrals (person_id, sent_at desc);
create index if not exists idx_case_referrals_nonprofit_status on public.case_referrals (nonprofit_id, status);
create index if not exists idx_case_referrals_target_program on public.case_referrals (target_program_id) where target_program_id is not null;
create index if not exists idx_program_income_limits_program on public.program_income_limits (program_id, income_basis, household_size);
create index if not exists idx_document_requests_person on public.document_requests (person_id, status);
create index if not exists idx_document_requests_nonprofit_status on public.document_requests (nonprofit_id, status);
create unique index if not exists idx_document_requests_token
  on public.document_requests (link_token_sha256) where link_token_sha256 is not null;

-- ---------------------------------------------------------------------------
-- Grants. Born-open, so revoke everything, then grant what the browser needs.
-- ---------------------------------------------------------------------------
revoke all on public.case_notes, public.case_referrals, public.program_income_limits, public.document_requests
  from anon, public, authenticated;
grant select, insert, update on public.case_notes to authenticated;
grant select, insert, update on public.case_referrals to authenticated;
grant select, insert, update on public.program_income_limits to authenticated;
grant select, insert, update on public.document_requests to authenticated;
grant all on public.case_notes, public.case_referrals, public.program_income_limits, public.document_requests
  to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.case_notes enable row level security;
alter table public.case_referrals enable row level security;
alter table public.program_income_limits enable row level security;
alter table public.document_requests enable row level security;

-- case_notes: read with the person; write your own drafts; signing is the
-- author's or leadership's act.
drop policy if exists case_notes_select_visible on public.case_notes;
create policy case_notes_select_visible on public.case_notes for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_notes_insert_author on public.case_notes;
create policy case_notes_insert_author on public.case_notes for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = case_notes.nonprofit_id)
  );
drop policy if exists case_notes_update_author on public.case_notes;
create policy case_notes_update_author on public.case_notes for update to authenticated
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and public.can_see_person(person_id)
    and (created_by = auth.uid() or _internal.is_tenant_leader(nonprofit_id))
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and public.can_see_person(person_id)
    and (created_by = auth.uid() or _internal.is_tenant_leader(nonprofit_id))
  );
drop policy if exists case_notes_service_all on public.case_notes;
create policy case_notes_service_all on public.case_notes for all to service_role using (true) with check (true);

-- case_referrals
drop policy if exists case_referrals_select_visible on public.case_referrals;
create policy case_referrals_select_visible on public.case_referrals for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_referrals_insert_member on public.case_referrals;
create policy case_referrals_insert_member on public.case_referrals for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and sent_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = case_referrals.nonprofit_id)
    and (target_program_id is null or exists (
      select 1 from public.nonprofit_programs np
      where np.id = target_program_id and np.nonprofit_id = case_referrals.nonprofit_id
    ))
  );
drop policy if exists case_referrals_update_visible on public.case_referrals;
create policy case_referrals_update_visible on public.case_referrals for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists case_referrals_service_all on public.case_referrals;
create policy case_referrals_service_all on public.case_referrals for all to service_role using (true) with check (true);

-- program_income_limits: every member reads; leadership writes.
drop policy if exists program_income_limits_select_member on public.program_income_limits;
create policy program_income_limits_select_member on public.program_income_limits for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id));
drop policy if exists program_income_limits_insert_leader on public.program_income_limits;
create policy program_income_limits_insert_leader on public.program_income_limits for insert to authenticated
  with check (
    _internal.is_tenant_leader(nonprofit_id)
    and created_by = auth.uid()
    and exists (
      select 1 from public.nonprofit_programs np
      where np.id = program_id and np.nonprofit_id = program_income_limits.nonprofit_id
    )
  );
drop policy if exists program_income_limits_update_leader on public.program_income_limits;
create policy program_income_limits_update_leader on public.program_income_limits for update to authenticated
  using (_internal.is_tenant_leader(nonprofit_id))
  with check (_internal.is_tenant_leader(nonprofit_id));
drop policy if exists program_income_limits_service_all on public.program_income_limits;
create policy program_income_limits_service_all on public.program_income_limits for all to service_role using (true) with check (true);

-- document_requests
drop policy if exists document_requests_select_visible on public.document_requests;
create policy document_requests_select_visible on public.document_requests for select to authenticated
  using (deleted_at is null and _internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists document_requests_insert_member on public.document_requests;
create policy document_requests_insert_member on public.document_requests for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and requested_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (select 1 from public.people p where p.id = person_id and p.nonprofit_id = document_requests.nonprofit_id)
  );
drop policy if exists document_requests_update_visible on public.document_requests;
create policy document_requests_update_visible on public.document_requests for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id))
  with check (_internal.is_member_of_tenant(nonprofit_id) and public.can_see_person(person_id));
drop policy if exists document_requests_service_all on public.document_requests;
create policy document_requests_service_all on public.document_requests for all to service_role using (true) with check (true);

commit;
