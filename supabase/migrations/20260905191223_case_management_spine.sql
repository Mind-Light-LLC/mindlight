-- Case management spine: people, program_enrollments, service_events.
--
-- Why this exists
--   public.program_beneficiaries puts the person's name and contact on a
--   per-program row with no org-level person id. The same survivor enrolled in
--   Shelter and in Legal Advocacy is two unrelated rows, so "how many people are
--   we serving" double counts and programs cannot tell each other who they are
--   serving. Verified on prod 2026-09-05: 0 rows in program_beneficiaries,
--   0 in program_surface_records, 0 in form_responses, 0 in
--   program_field_proposals. The case layer has never held a row, so restructuring
--   it is free today and gets more expensive every week a row lands in the old
--   shape.
--
-- The model
--   people              one row per human at ORG scope. The only thing here that
--                       must be a real column is the person id, because counting
--                       and cross-program visibility both hang on it.
--   program_enrollments person x program. A fixed lifecycle (status) plus a
--                       generated stage from workspace_config.program_case_v1.
--                       A referral is an enrollment that points at its source
--                       enrollment. This is what a caseworker calls a case.
--   service_events      enrollment x service x date x quantity. The evidence
--                       layer: the "work" and "evidence" steps of
--                       funding -> work -> evidence -> impact -> funder.
--
--   Everything Phil generates for a program (service catalog, intake fields,
--   stages, surface modules) is configuration in workspace_config, never schema.
--   This extends the call program_surface_records already made: a new module is
--   a renderer plus a data shape, never a migration.
--
-- Confidentiality (decided 2026-09-05: BOTH flags)
--   Domestic violence agencies operate under VAWA and FVPSA rules that restrict
--   disclosure of survivor identity even inside the agency. A person is
--   restricted-effective when people.restricted is true OR they hold any
--   enrollment in a program with nonprofit_programs.confidential = true. A
--   restricted person is visible only to org leadership and to the staff who own
--   one of that person's enrollments. Counts are NOT a disclosure and include
--   restricted people; row reads are gated by public.can_see_person().
--
-- Counts are numbers, never rows
--   public.people_served_count() is SECURITY DEFINER, checks membership on its
--   first line, and returns only aggregates. Never a SECURITY DEFINER view: a
--   view would hand every member every row (v_fund_class_balances, 2026-08-25).
--
-- Born-open
--   Verified 2026-09-05: the default ACL on public grants anon=rxtm and
--   authenticated=arwdDxtm on every new table, and EXECUTE to anon and
--   authenticated on every new function (program_surface_records still carries
--   anon SELECT for this reason). The REVOKEs below are the load-bearing lines.
--
-- Fold, not drop
--   program_beneficiaries rows are copied into people + program_enrollments,
--   idempotently. The table is marked deprecated and NOT dropped: destructive
--   waits for a human, in its own migration.
--
-- Additive only. RLS on. Every policy names its role.

begin;

-- ---------------------------------------------------------------------------
-- nonprofit_programs.confidential: the program-level confidentiality flag.
-- ---------------------------------------------------------------------------
alter table public.nonprofit_programs
  add column if not exists confidential boolean not null default false;

comment on column public.nonprofit_programs.confidential is
  'When true, every person enrolled in this program is treated as restricted: visible only to org leadership and to the staff who own one of their enrollments. Composed into public.can_see_person().';

-- ---------------------------------------------------------------------------
-- people
-- ---------------------------------------------------------------------------
create table if not exists public.people (
  id               uuid primary key default gen_random_uuid(),
  nonprofit_id     text not null references public.nonprofits(id) on delete cascade,
  tenant_id        text not null generated always as (nonprofit_id) stored,
  display_name     text not null,
  first_name       text,
  last_name        text,
  email            text,
  phone            text,
  date_of_birth    date,
  city             text,
  state            text,
  restricted       boolean not null default false,
  custom_fields    jsonb not null default '{}'::jsonb,
  notes            text,
  source_system    text not null default 'mindlight',
  source_record_id text,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

comment on table public.people is
  'One row per human served, at org scope. Programs share the person; they never message each other. Restricted rows are gated by public.can_see_person(). Dedup on email or phone is deliberately NOT unique: shared contacts are normal for survivors and households.';

revoke all on public.people from anon;
revoke all on public.people from public;
revoke all on public.people from authenticated;
grant select, insert, update on public.people to authenticated;

create index if not exists idx_people_nonprofit_active
  on public.people (nonprofit_id) where deleted_at is null;
create index if not exists idx_people_nonprofit_email
  on public.people (nonprofit_id, lower(email)) where email is not null;
create unique index if not exists idx_people_fold_source
  on public.people (nonprofit_id, source_system, source_record_id)
  where source_record_id is not null;

drop trigger if exists set_people_updated_at on public.people;
create trigger set_people_updated_at
  before update on public.people
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- program_enrollments
-- ---------------------------------------------------------------------------
create table if not exists public.program_enrollments (
  id                          uuid primary key default gen_random_uuid(),
  nonprofit_id                text not null references public.nonprofits(id) on delete cascade,
  tenant_id                   text not null generated always as (nonprofit_id) stored,
  program_id                  uuid not null references public.nonprofit_programs(id) on delete cascade,
  person_id                   uuid not null references public.people(id) on delete cascade,
  status                      text not null default 'active'
                                check (status in ('referred', 'waitlisted', 'active', 'paused', 'exited')),
  stage                       text,
  owner_profile_id            uuid references auth.users(id) on delete set null,
  referred_from_enrollment_id uuid references public.program_enrollments(id) on delete set null,
  enrolled_at                 date not null default current_date,
  exited_at                   date,
  exit_reason                 text,
  intake                      jsonb not null default '{}'::jsonb,
  notes                       text,
  source_system               text not null default 'mindlight',
  source_record_id            text,
  created_by                  uuid references auth.users(id) on delete set null,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  deleted_at                  timestamptz,
  constraint program_enrollments_exit_consistent
    check ((status = 'exited') = (exited_at is not null))
);

comment on table public.program_enrollments is
  'Person x program. status is the fixed lifecycle; stage is the program''s own generated stage from workspace_config.program_case_v1. A referral is a row whose referred_from_enrollment_id names its source. What a caseworker calls a case.';

revoke all on public.program_enrollments from anon;
revoke all on public.program_enrollments from public;
revoke all on public.program_enrollments from authenticated;
grant select, insert, update on public.program_enrollments to authenticated;

create unique index if not exists idx_program_enrollments_open_once
  on public.program_enrollments (program_id, person_id) where exited_at is null;
create index if not exists idx_program_enrollments_org_status
  on public.program_enrollments (nonprofit_id, status);
create index if not exists idx_program_enrollments_person
  on public.program_enrollments (person_id);
create index if not exists idx_program_enrollments_program_status
  on public.program_enrollments (program_id, status);
create index if not exists idx_program_enrollments_owner
  on public.program_enrollments (owner_profile_id) where owner_profile_id is not null;
create unique index if not exists idx_program_enrollments_fold_source
  on public.program_enrollments (nonprofit_id, source_system, source_record_id)
  where source_record_id is not null;

drop trigger if exists set_program_enrollments_updated_at on public.program_enrollments;
create trigger set_program_enrollments_updated_at
  before update on public.program_enrollments
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- service_events (append-only from the browser)
-- ---------------------------------------------------------------------------
create table if not exists public.service_events (
  id                 uuid primary key default gen_random_uuid(),
  nonprofit_id       text not null references public.nonprofits(id) on delete cascade,
  tenant_id          text not null generated always as (nonprofit_id) stored,
  program_id         uuid not null references public.nonprofit_programs(id) on delete cascade,
  enrollment_id      uuid not null references public.program_enrollments(id) on delete cascade,
  person_id          uuid not null references public.people(id) on delete cascade,
  service_id         text not null,
  service_label      text not null,
  unit               text,
  quantity           numeric not null default 1 check (quantity >= 0),
  occurred_at        timestamptz not null default now(),
  source             text not null default 'staff'
                       check (source in ('staff', 'field_proposal', 'import', 'phil')),
  source_proposal_id uuid references public.program_field_proposals(id) on delete set null,
  data               jsonb not null default '{}'::jsonb,
  recorded_by        uuid references auth.users(id) on delete set null,
  source_system      text not null default 'mindlight',
  source_record_id   text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);

comment on table public.service_events is
  'One service delivered to one enrollment: what, when, how much. service_id names an entry in the program''s workspace_config.program_case_v1.services; service_label and unit are denormalized so history survives catalog edits. Append-only from the browser: a correction is a new event with data.corrects = <id>.';

revoke all on public.service_events from anon;
revoke all on public.service_events from public;
revoke all on public.service_events from authenticated;
grant select, insert on public.service_events to authenticated;

create index if not exists idx_service_events_org_time
  on public.service_events (nonprofit_id, occurred_at desc);
create index if not exists idx_service_events_enrollment_time
  on public.service_events (enrollment_id, occurred_at desc);
create index if not exists idx_service_events_program_service_time
  on public.service_events (program_id, service_id, occurred_at desc);
create index if not exists idx_service_events_person
  on public.service_events (person_id);

-- updated_at and deleted_at exist for the row contract (audit, CDC, erasure);
-- the browser holds no UPDATE grant, so both move only through service paths.
drop trigger if exists set_service_events_updated_at on public.service_events;
create trigger set_service_events_updated_at
  before update on public.service_events
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER with an empty search_path, every reference
-- schema-qualified, revoked from public and anon on creation (functions are
-- born EXECUTE-to-anon here). Each returns a boolean about the caller or an
-- aggregate; none returns a row.
-- ---------------------------------------------------------------------------

-- Leadership: the roles the existing beneficiary policies already treat as
-- managers, plus the ownership table and the org owner. Team is ACCESS,
-- nonprofit_admins is OWNERSHIP; both count here.
create or replace function _internal.is_tenant_leader(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.nonprofit_team t
    where t.nonprofit_id = p_nonprofit_id
      and t.profile_id = auth.uid()
      and (t.status is null or t.status in ('active', 'approved'))
      and t.role in ('founder', 'executive_director', 'admin', 'program_director', 'owner')
  )
  or exists (
    select 1 from public.nonprofit_admins a
    where a.nonprofit_id = p_nonprofit_id
      and a.user_id = auth.uid()
      and (a.status is null or a.status in ('active', 'approved'))
      and a.role in ('owner', 'admin')
  )
  or exists (
    select 1 from public.nonprofits n
    where n.id = p_nonprofit_id
      and n.owner_id = auth.uid()
  )
$$;
revoke all on function _internal.is_tenant_leader(text) from public;
revoke all on function _internal.is_tenant_leader(text) from anon;
grant execute on function _internal.is_tenant_leader(text) to authenticated;
grant execute on function _internal.is_tenant_leader(text) to service_role;
comment on function _internal.is_tenant_leader(text) is
  'True when the current user leads the org: a leadership role on nonprofit_team, an active row on nonprofit_admins, or nonprofits.owner_id. Sibling of is_member_of_tenant.';

-- Whether the caller may READ a person, given the person's own columns.
-- Composes membership, the person flag, the program flag, leadership,
-- creator, enrollment ownership, and the platform admin override. The one
-- enforcement point for confidentiality.
--
-- Why it takes columns and not an id. The people SELECT policy is evaluated on
-- INSERT ... RETURNING, and a lookup by id cannot see a row inserted by the
-- same statement (same command id), so an id-based gate refused every insert
-- that returned its row. Proven on 2026-09-05 inside a rolled-back
-- transaction, then fixed here. Reading the row's own columns needs no
-- lookup; the two subqueries touch other tables only.
create or replace function public.person_visible(
  p_nonprofit_id text,
  p_restricted boolean,
  p_created_by uuid,
  p_person_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select _internal.is_member_of_tenant(p_nonprofit_id)
    and (
      not (
        coalesce(p_restricted, false)
        or exists (
          select 1
          from public.program_enrollments e
          join public.nonprofit_programs np on np.id = e.program_id
          where e.person_id = p_person_id
            and np.confidential
        )
      )
      or _internal.is_tenant_leader(p_nonprofit_id)
      or _internal.is_platform_admin()
      -- The staff member who entered the person already knows them, and must
      -- be able to enroll them in the same breath (the enrollment insert
      -- requires visibility). Without this, a non-leader adding a
      -- confidential person fails closed and can never finish.
      or p_created_by = auth.uid()
      or exists (
        select 1 from public.program_enrollments e
        where e.person_id = p_person_id
          and e.owner_profile_id = auth.uid()
      )
    )
$$;
revoke all on function public.person_visible(text, boolean, uuid, uuid) from public;
revoke all on function public.person_visible(text, boolean, uuid, uuid) from anon;
grant execute on function public.person_visible(text, boolean, uuid, uuid) to authenticated;
grant execute on function public.person_visible(text, boolean, uuid, uuid) to service_role;
comment on function public.person_visible(text, boolean, uuid, uuid) is
  'Confidentiality gate, evaluated on the person row''s own columns so it holds under INSERT ... RETURNING. A restricted-effective person (restricted OR any enrollment in a confidential program) is visible only to org leadership, platform admins, the staff member who created the row, and the owner of one of their enrollments.';

-- The same rule by person id, for the enrollment and service event policies
-- (there the person row already exists, so a lookup is safe).
create or replace function public.can_see_person(p_person_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.people p
    where p.id = p_person_id
      and p.deleted_at is null
      and public.person_visible(p.nonprofit_id, p.restricted, p.created_by, p.id)
  )
$$;
revoke all on function public.can_see_person(uuid) from public;
revoke all on function public.can_see_person(uuid) from anon;
grant execute on function public.can_see_person(uuid) to authenticated;
grant execute on function public.can_see_person(uuid) to service_role;
comment on function public.can_see_person(uuid) is
  'public.person_visible() by person id, for program_enrollments and service_events reads. Returns a boolean about the caller, never a row.';

-- The count. Numbers only. Restricted people are included: a number is not a
-- disclosure. Window defaults to the trailing 30 days. An enrollment counts
-- when its open interval overlaps the window and the person was actually
-- served (referred and waitlisted are not served yet).
create or replace function public.people_served_count(
  p_nonprofit_id text,
  p_from date default null,
  p_to date default null,
  p_program_id uuid default null
)
returns table (active_people bigint, enrollments bigint, service_events bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date := coalesce(p_from, current_date - 30);
  v_to date := coalesce(p_to, current_date);
begin
  if not (_internal.is_member_of_tenant(p_nonprofit_id) or _internal.is_platform_admin()) then
    raise insufficient_privilege using message = 'people_served_count: not a member of this organization';
  end if;

  return query
  select
    (
      select count(distinct e.person_id)
      from public.program_enrollments e
      where e.nonprofit_id = p_nonprofit_id
        and (p_program_id is null or e.program_id = p_program_id)
        and e.deleted_at is null
        and e.status in ('active', 'paused', 'exited')
        and e.enrolled_at <= v_to
        and coalesce(e.exited_at, current_date) >= v_from
    ) as active_people,
    (
      select count(*)
      from public.program_enrollments e
      where e.nonprofit_id = p_nonprofit_id
        and (p_program_id is null or e.program_id = p_program_id)
        and e.deleted_at is null
        and e.status in ('active', 'paused', 'exited')
        and e.enrolled_at <= v_to
        and coalesce(e.exited_at, current_date) >= v_from
    ) as enrollments,
    (
      select count(*)
      from public.service_events s
      where s.nonprofit_id = p_nonprofit_id
        and (p_program_id is null or s.program_id = p_program_id)
        and s.deleted_at is null
        and s.occurred_at::date between v_from and v_to
    ) as service_events;
end;
$$;
revoke all on function public.people_served_count(text, date, date, uuid) from public;
revoke all on function public.people_served_count(text, date, date, uuid) from anon;
grant execute on function public.people_served_count(text, date, date, uuid) to authenticated;
grant execute on function public.people_served_count(text, date, date, uuid) to service_role;
comment on function public.people_served_count(text, date, date, uuid) is
  'Distinct people served, enrollments, and service events for an org (optionally one program) in a date window. Membership checked first; raises for a non-member. Aggregates only, never rows, so restricted people are counted without being disclosed.';

-- ---------------------------------------------------------------------------
-- RLS. Default deny, every policy TO authenticated, service_role named
-- explicitly so the intent survives a future RLS-forced setting.
-- ---------------------------------------------------------------------------
alter table public.people enable row level security;
alter table public.program_enrollments enable row level security;
alter table public.service_events enable row level security;

-- people
drop policy if exists people_select_visible on public.people;
create policy people_select_visible
  on public.people for select to authenticated
  using (
    deleted_at is null
    and public.person_visible(nonprofit_id, restricted, created_by, id)
  );

drop policy if exists people_insert_member on public.people;
create policy people_insert_member
  on public.people for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
  );

drop policy if exists people_update_leader_or_owner on public.people;
create policy people_update_leader_or_owner
  on public.people for update to authenticated
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and (
      _internal.is_tenant_leader(nonprofit_id)
      or exists (
        select 1 from public.program_enrollments e
        where e.person_id = people.id and e.owner_profile_id = auth.uid()
      )
    )
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and (
      _internal.is_tenant_leader(nonprofit_id)
      or exists (
        select 1 from public.program_enrollments e
        where e.person_id = people.id and e.owner_profile_id = auth.uid()
      )
    )
  );

drop policy if exists people_service_all on public.people;
create policy people_service_all
  on public.people for all to service_role
  using (true) with check (true);

-- program_enrollments
drop policy if exists program_enrollments_select_visible on public.program_enrollments;
create policy program_enrollments_select_visible
  on public.program_enrollments for select to authenticated
  using (
    deleted_at is null
    and _internal.is_member_of_tenant(nonprofit_id)
    and public.can_see_person(person_id)
  );

drop policy if exists program_enrollments_insert_member on public.program_enrollments;
create policy program_enrollments_insert_member
  on public.program_enrollments for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (
      select 1 from public.nonprofit_programs np
      where np.id = program_id and np.nonprofit_id = program_enrollments.nonprofit_id
    )
  );

drop policy if exists program_enrollments_update_leader_or_owner on public.program_enrollments;
create policy program_enrollments_update_leader_or_owner
  on public.program_enrollments for update to authenticated
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and (_internal.is_tenant_leader(nonprofit_id) or owner_profile_id = auth.uid())
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and (_internal.is_tenant_leader(nonprofit_id) or owner_profile_id = auth.uid())
  );

drop policy if exists program_enrollments_service_all on public.program_enrollments;
create policy program_enrollments_service_all
  on public.program_enrollments for all to service_role
  using (true) with check (true);

-- service_events
drop policy if exists service_events_select_visible on public.service_events;
create policy service_events_select_visible
  on public.service_events for select to authenticated
  using (
    deleted_at is null
    and _internal.is_member_of_tenant(nonprofit_id)
    and public.can_see_person(person_id)
  );

drop policy if exists service_events_insert_member on public.service_events;
create policy service_events_insert_member
  on public.service_events for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and recorded_by = auth.uid()
    and public.can_see_person(person_id)
    and exists (
      select 1 from public.program_enrollments e
      where e.id = enrollment_id
        and e.person_id = service_events.person_id
        and e.program_id = service_events.program_id
        and e.nonprofit_id = service_events.nonprofit_id
    )
  );

drop policy if exists service_events_service_all on public.service_events;
create policy service_events_service_all
  on public.service_events for all to service_role
  using (true) with check (true);

-- ---------------------------------------------------------------------------
-- Fold program_beneficiaries into the spine. Idempotent through the unique
-- partial indexes on (nonprofit_id, source_system, source_record_id).
-- ---------------------------------------------------------------------------
insert into public.people (
  nonprofit_id, display_name, first_name, last_name, email, phone, city, state,
  custom_fields, notes, source_system, source_record_id, created_at, updated_at
)
select
  b.nonprofit_id,
  trim(concat_ws(' ', b.first_name, b.last_name)),
  b.first_name, b.last_name, b.email, b.phone, b.city, b.state,
  coalesce(b.custom_fields, '{}'::jsonb), b.notes,
  'program_beneficiaries_fold', b.id::text, b.created_at, b.updated_at
from public.program_beneficiaries b
where b.deleted_at is null
on conflict do nothing;

insert into public.program_enrollments (
  nonprofit_id, program_id, person_id, status, enrolled_at, exited_at, exit_reason,
  notes, source_system, source_record_id, created_at, updated_at
)
select
  b.nonprofit_id,
  b.program_id,
  p.id,
  case b.status
    when 'waitlisted' then 'waitlisted'
    when 'inactive' then 'exited'
    when 'graduated' then 'exited'
    else 'active'
  end,
  coalesce(b.enrollment_date, b.created_at::date),
  case when b.status in ('inactive', 'graduated') then b.updated_at::date else null end,
  case when b.status = 'graduated' then 'graduated' else null end,
  b.notes,
  'program_beneficiaries_fold', b.id::text, b.created_at, b.updated_at
from public.program_beneficiaries b
join public.people p
  on p.nonprofit_id = b.nonprofit_id
 and p.source_system = 'program_beneficiaries_fold'
 and p.source_record_id = b.id::text
where b.deleted_at is null
on conflict do nothing;

comment on table public.program_beneficiaries is
  'DEPRECATED 2026-09-05: folded into public.people + public.program_enrollments. Read and write the spine. Drop is a separate destructive migration that waits for a human.';

commit;
