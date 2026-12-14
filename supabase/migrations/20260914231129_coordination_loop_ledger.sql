-- 20260914231129_coordination_loop_ledger.sql
--
-- Allocated by: npm run migrations:new -- coordination_loop_ledger
--
-- The coordination proof contract (docs/product/COORDINATION_LOOP.md, T378).
-- BUILD_MAP.md's infrastructure claim gate ends with "three completed loops
-- with no operator bypass", and on 2026-09-14 it read 0 of 3 because nothing
-- in this database could hold a loop: the six steps were prose. This migration
-- gives every step a row, records who made it and through which door, mints
-- the organization's clock on each, and measures operator bypass instead of
-- asking anyone to declare it. It runs after 20260914230500_volunteer_enquiries
-- (T382), which created the proposal row and outbound_messages.enquiry_id.
--
-- ADDS, additive only: public.coordination_loops (one row per loop),
-- public.coordination_loop_steps (append-only evidence), the request-context
-- reader, the membership and staff probes, the principal derivation, the
-- recorder, the guards, two recorder triggers (volunteer_enquiries,
-- outbound_messages) and the receipt. Nothing dropped, altered or backfilled.
--
-- HOW BYPASS IS MEASURED. PostgREST exposes the caller's JWT role as
-- request.jwt.claims and every request header as request.headers; each Edge
-- door sends x-mindlight-door: <function name>. A service-role write with no
-- door header is a script holding the key; a role that is neither anon,
-- authenticated nor service_role is psql, the dashboard or a migration; a human
-- stamped on a row who is not an active member of the organization is someone
-- acting on its behalf. All three derive principal_kind = 'operator', which
-- sets coordination_loops.bypassed, and nothing clears it. The derivation runs
-- inside the trigger, so it sees the write however it arrived.
--
-- GRANTS. Both tables are born granting anon SELECT (rxtm) and authenticated
-- the full verb set (postgres default ACL, read live at preflight); REVOKE ALL
-- strips both, then SELECT alone returns to authenticated behind an
-- active-membership policy (the outbound_messages shape). service_role keeps
-- its born grants, but the guards refuse any direct write at
-- pg_trigger_depth() <= 1: the recorder writes at depth 2, from inside the
-- row's own trigger, so even the key cannot forge a step.
--
-- FAIL-CLOSED. The recorder is an audit writer: a step that cannot be recorded
-- fails the parent write. Its Trail emission goes through audit.emit_event,
-- whose tick takes the organization's row lock (20260911191251).
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. The ledger
-- ---------------------------------------------------------------------------

create table if not exists public.coordination_loops (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  kind text not null constraint coordination_loops_kind_check
    check (kind in ('volunteer_enquiry')),
  proposal_table text not null,
  proposal_id text not null,
  status text not null default 'open' constraint coordination_loops_status_check
    check (status in ('open', 'completed', 'declined')),
  outcome text constraint coordination_loops_outcome_check
    check (outcome is null or outcome in ('confirmed', 'declined', 'failed')),
  bypassed boolean not null default false,
  platform_staff_acted boolean not null default false,
  opened_clock bigint,
  completed_clock bigint,
  opened_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  constraint coordination_loops_one_per_proposal unique (proposal_table, proposal_id),
  constraint coordination_loops_terminal_stamped check (
    status = 'open' or (completed_at is not null and outcome is not null)
  )
);

comment on table public.coordination_loops is
  'One row per coordination loop (docs/product/COORDINATION_LOOP.md): the proposal it started from, its status and outcome, and the two honesty flags. bypassed is set when any step derives principal_kind operator and is never cleared; platform_staff_acted when a human step was made by a Mind Light address. Written only by the recorder inside the row triggers (guard refuses depth <= 1). A loop counts toward the infrastructure claim gate when status = completed, outcome = confirmed, and both flags are false.';

create table if not exists public.coordination_loop_steps (
  id uuid primary key default gen_random_uuid(),
  loop_id uuid not null references public.coordination_loops(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  seq smallint not null constraint coordination_loop_steps_seq_check check (seq between 1 and 6),
  step text not null constraint coordination_loop_steps_step_check
    check (step in ('claimed', 'published', 'proposed', 'gated', 'approved', 'executed', 'recorded')),
  object_table text not null,
  object_id text not null,
  actor_id uuid,
  principal_kind text not null constraint coordination_loop_steps_principal_check
    check (principal_kind in ('org_member', 'external_actor', 'system', 'operator')),
  request_role text,
  door text,
  actor_is_platform_staff boolean not null default false,
  trail_event_id uuid,
  clock bigint,
  detail jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text
);

comment on table public.coordination_loop_steps is
  'Append-only evidence for a coordination loop. seq is the BUILD_MAP.md step number (1 claimed, 2 published, 3 proposed, 4 gated, 5 approved and executed, 6 recorded). request_role is the JWT role PostgREST saw (session_user when there was no request), door is the x-mindlight-door header the Edge function sent, actor_id is the human stamped on the row, principal_kind is derived from all three by public.coordination_principal_kind. trail_event_id and clock are the audit.outbox_events row minted for this step. UPDATE and DELETE raise for every role; INSERT is refused outside the recorder (pg_trigger_depth() <= 1).';

create index if not exists idx_coordination_loop_steps_loop
  on public.coordination_loop_steps (loop_id, seq, recorded_at);
create index if not exists idx_coordination_loops_org_status
  on public.coordination_loops (nonprofit_id, status);

drop trigger if exists coordination_loops_touch_updated_at on public.coordination_loops;
create trigger coordination_loops_touch_updated_at
  before update on public.coordination_loops
  for each row execute function public.update_updated_at_column();

alter table public.coordination_loops enable row level security;
alter table public.coordination_loop_steps enable row level security;
revoke all on table public.coordination_loops from anon;
revoke all on table public.coordination_loops from authenticated;
revoke all on table public.coordination_loop_steps from anon;
revoke all on table public.coordination_loop_steps from authenticated;
grant select on table public.coordination_loops to authenticated;
grant select on table public.coordination_loop_steps to authenticated;

drop policy if exists coordination_loops_select_org on public.coordination_loops;
create policy coordination_loops_select_org
  on public.coordination_loops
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

drop policy if exists coordination_loop_steps_select_org on public.coordination_loop_steps;
create policy coordination_loop_steps_select_org
  on public.coordination_loop_steps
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

-- ---------------------------------------------------------------------------
-- 2. Who is writing: the request context, membership, staff, principal kind
-- ---------------------------------------------------------------------------

create or replace function public.coordination_request_context(
  out request_role text,
  out door text
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims  jsonb;
  v_headers jsonb;
begin
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    v_claims := null;
  end;
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  request_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    v_claims ->> 'role',
    session_user::text
  );
  door := nullif(v_headers ->> 'x-mindlight-door', '');
end;
$$;

comment on function public.coordination_request_context() is
  'The JWT role PostgREST saw for this request (session_user when there is no request: psql, the dashboard, a migration) and the x-mindlight-door header the calling Edge function sent, or null. Read inside the recorder so a write is classified by how it arrived, not by what it claims.';

create or replace function public.coordination_is_member(p_nonprofit_id text, p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_actor is not null and (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = p_actor
        and t.status = 'active'
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = p_actor
        and a.status = 'active'
    )
  );
$$;

comment on function public.coordination_is_member(text, uuid) is
  'Active membership in the organization by either table: nonprofit_team (access) or nonprofit_admins (ownership). The floor for principal_kind org_member.';

create or replace function public.coordination_is_platform_staff(p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_actor is not null and exists (
    select 1 from public.profiles p
    where p.id = p_actor
      and lower(coalesce(p.email, '')) ~ '@(mindlight\.studio|mindlightfilms\.net|mindlightfilms\.com)$'
  );
$$;

comment on function public.coordination_is_platform_staff(uuid) is
  'A profile on a Mind Light address. Sets coordination_loops.platform_staff_acted on any human step; a Mind Light person on the organization''s team is a member by the table and still not the nonprofit completing its own loop.';

create or replace function public.coordination_principal_kind(
  p_nonprofit_id text,
  p_actor        uuid,
  p_system       boolean,
  p_request_role text,
  p_door         text
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_request_role is null
      or p_request_role not in ('anon', 'authenticated', 'service_role') then 'operator'
    when p_request_role = 'service_role' and p_door is null then 'operator'
    when p_request_role = 'anon' then 'external_actor'
    when p_system then 'system'
    when p_actor is null and p_door = 'volunteer-enquiry' then 'external_actor'
    when public.coordination_is_member(p_nonprofit_id, p_actor) then 'org_member'
    else 'operator'
  end;
$$;

comment on function public.coordination_principal_kind(text, uuid, boolean, text, text) is
  'The closed set behind every step: external_actor (the public door, no human stamped), org_member (a stamped human with active membership), system (a door advancing a row as the consequence of an approved action), operator (psql or the dashboard, a service-role write with no door header, or a human who is not a member of the organization). operator is what "operator bypass" means.';

-- ---------------------------------------------------------------------------
-- 3. The recorder
-- ---------------------------------------------------------------------------

create or replace function public.coordination_record_step(
  p_loop_id      uuid,
  p_nonprofit_id text,
  p_seq          smallint,
  p_step         text,
  p_object_table text,
  p_object_id    text,
  p_actor        uuid,
  p_system       boolean,
  p_detail       jsonb,
  p_resolved     boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role      text;
  v_door      text;
  v_principal text;
  v_staff     boolean;
  v_event     uuid;
  v_clock     bigint;
  v_step      uuid;
begin
  select request_role, door into v_role, v_door from public.coordination_request_context();

  if p_resolved then
    -- A precondition observed when the loop opened (the claim, the posting):
    -- attributed to the row's own human, judged by membership alone. The
    -- request context belongs to the recorder, not to that earlier act.
    v_role := null;
    v_door := null;
    v_principal := case
      when public.coordination_is_member(p_nonprofit_id, p_actor) then 'org_member'
      else 'operator'
    end;
  else
    v_principal := public.coordination_principal_kind(p_nonprofit_id, p_actor, p_system, v_role, v_door);
  end if;

  v_staff := p_actor is not null and public.coordination_is_platform_staff(p_actor);

  v_event := audit.emit_event(
    p_nonprofit_id,
    'coordination.step_recorded',
    'coordination_loop',
    p_loop_id::text,
    jsonb_build_object(
      'seq', p_seq,
      'step', p_step,
      'principal_kind', v_principal,
      'object_table', p_object_table,
      'object_id', p_object_id,
      'door', v_door
    ),
    1,
    'mindlight',
    null,
    p_actor,
    0
  );
  select e.clock into v_clock from audit.outbox_events e where e.id = v_event;

  insert into public.coordination_loop_steps
    (loop_id, nonprofit_id, seq, step, object_table, object_id, actor_id, principal_kind,
     request_role, door, actor_is_platform_staff, trail_event_id, clock, detail)
  values
    (p_loop_id, p_nonprofit_id, p_seq, p_step, p_object_table, p_object_id, p_actor, v_principal,
     v_role, v_door, v_staff, v_event, v_clock, coalesce(p_detail, '{}'::jsonb))
  returning id into v_step;

  update public.coordination_loops
     set bypassed = bypassed or (v_principal = 'operator'),
         platform_staff_acted = platform_staff_acted or v_staff
   where id = p_loop_id;

  return v_step;
end;
$$;

comment on function public.coordination_record_step(uuid, text, smallint, text, text, text, uuid, boolean, jsonb, boolean) is
  'Writes one step: derives the principal from the request context and the stamped human, mints the organization''s clock through audit.emit_event, inserts the step at trigger depth 2, and raises the loop''s bypassed and platform_staff_acted flags. Fail-closed: a step that cannot be recorded fails the parent write.';

-- ---------------------------------------------------------------------------
-- 4. The guards: trigger-written, immutable
-- ---------------------------------------------------------------------------

create or replace function public.coordination_guard_ledger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if TG_OP = 'TRUNCATE' then
    raise exception 'Coordination loop evidence cannot be removed.' using errcode = 'check_violation';
  end if;
  if TG_TABLE_NAME = 'coordination_loop_steps' then
    if TG_OP = 'UPDATE' then
      raise exception 'Coordination loop steps are immutable.' using errcode = 'check_violation';
    end if;
    if TG_OP = 'DELETE' and pg_trigger_depth() <= 1 then
      raise exception 'Coordination loop steps cannot be deleted; they go with their loop.' using errcode = 'check_violation';
    end if;
    if TG_OP = 'INSERT' and pg_trigger_depth() <= 1 then
      raise exception 'Coordination loop steps are written by the recorder, not by callers.' using errcode = 'check_violation';
    end if;
  elsif pg_trigger_depth() <= 1 then
    -- INSERT and UPDATE belong to the recorder; DELETE only cascades from the
    -- organization (a cascade runs inside the referential trigger, depth 2).
    raise exception 'Coordination loops are written by the recorder, not by callers.' using errcode = 'check_violation';
  end if;
  return case when TG_OP = 'DELETE' then old else new end;
end;
$$;

comment on function public.coordination_guard_ledger() is
  'Refuses a direct write to the ledger from any role, service_role included: the recorder writes from inside the row triggers at depth 2, a caller writes at depth 1. Steps never change; a loop row changes only through the recorder; deletion only cascades from the organization.';

drop trigger if exists coordination_loops_guard on public.coordination_loops;
create trigger coordination_loops_guard
  before insert or update or delete on public.coordination_loops
  for each row execute function public.coordination_guard_ledger();
drop trigger if exists coordination_loops_guard_truncate on public.coordination_loops;
create trigger coordination_loops_guard_truncate
  before truncate on public.coordination_loops
  for each statement execute function public.coordination_guard_ledger();
drop trigger if exists coordination_loop_steps_guard on public.coordination_loop_steps;
create trigger coordination_loop_steps_guard
  before insert or update or delete on public.coordination_loop_steps
  for each row execute function public.coordination_guard_ledger();
drop trigger if exists coordination_loop_steps_guard_truncate on public.coordination_loop_steps;
create trigger coordination_loop_steps_guard_truncate
  before truncate on public.coordination_loop_steps
  for each statement execute function public.coordination_guard_ledger();

-- ---------------------------------------------------------------------------
-- 5. The recorder triggers
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_volunteer_enquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop        uuid;
  v_admin       record;
  v_opportunity record;
  v_step        uuid;
  v_clock       bigint;
  v_message_id  uuid;
begin
  if TG_OP = 'INSERT' then
    insert into public.coordination_loops (nonprofit_id, kind, proposal_table, proposal_id, status)
    values (new.nonprofit_id, 'volunteer_enquiry', 'volunteer_enquiries', new.id::text, 'open')
    returning id into v_loop;

    -- Step 1, resolved: the organization is claimed.
    select a.id, a.user_id, a.role
      into v_admin
      from public.nonprofit_admins a
     where a.nonprofit_id = new.nonprofit_id and a.status = 'active'
     order by a.created_at nulls last, a.id
     limit 1;
    if found then
      perform public.coordination_record_step(
        v_loop, new.nonprofit_id, 1::smallint, 'claimed', 'nonprofit_admins', v_admin.id::text,
        v_admin.user_id, false, jsonb_build_object('role', v_admin.role, 'resolved_at_open', true), true);
    end if;

    -- Step 2, resolved: the posting the stranger answered, as published.
    if new.opportunity_id is not null then
      select o.id, o.created_by, o.status, o.created_at, o.updated_at
        into v_opportunity
        from public.volunteer_opportunities o
       where o.id = new.opportunity_id;
      if found then
        perform public.coordination_record_step(
          v_loop, new.nonprofit_id, 2::smallint, 'published', 'volunteer_opportunities', v_opportunity.id::text,
          v_opportunity.created_by, false,
          jsonb_build_object('status', v_opportunity.status, 'created_at', v_opportunity.created_at,
                             'updated_at', v_opportunity.updated_at, 'resolved_at_open', true),
          true);
      end if;
    end if;

    -- Step 3: the proposal itself. No PII in the detail; the row holds it.
    v_step := public.coordination_record_step(
      v_loop, new.nonprofit_id, 3::smallint, 'proposed', 'volunteer_enquiries', new.id::text,
      null, false,
      jsonb_build_object('opportunity_id', new.opportunity_id, 'has_note', new.note is not null,
                         'observed', new.opportunity_snapshot),
      false);
    select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
    update public.coordination_loops set opened_clock = v_clock where id = v_loop;
    return new;
  end if;

  -- UPDATE OF status
  select l.id into v_loop
    from public.coordination_loops l
   where l.proposal_table = 'volunteer_enquiries' and l.proposal_id = new.id::text;
  if v_loop is null then
    return new;
  end if;

  if old.status = 'pending' and new.status = 'confirming' then
    select m.id into v_message_id
      from public.outbound_messages m
     where m.enquiry_id = new.id and m.deleted_at is null
     order by m.created_at desc
     limit 1;
    perform public.coordination_record_step(
      v_loop, new.nonprofit_id, 4::smallint, 'gated', 'volunteer_enquiries', new.id::text,
      new.decided_by, false,
      jsonb_build_object('decision', 'confirm', 'message_id', v_message_id, 'decided_at', new.decided_at),
      false);

  elsif old.status = 'pending' and new.status = 'declined' then
    v_step := public.coordination_record_step(
      v_loop, new.nonprofit_id, 4::smallint, 'gated', 'volunteer_enquiries', new.id::text,
      new.decided_by, false,
      jsonb_build_object('decision', 'decline', 'decided_at', new.decided_at,
                         'has_note', new.decision_note is not null),
      false);
    select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
    update public.coordination_loops
       set status = 'declined', outcome = 'declined', completed_at = now(), completed_clock = v_clock
     where id = v_loop;

  elsif old.status = 'confirming' and new.status = 'confirmed' then
    v_step := public.coordination_record_step(
      v_loop, new.nonprofit_id, 6::smallint, 'recorded', 'volunteer_enquiries', new.id::text,
      null, true, jsonb_build_object('status', 'confirmed'), false);
    select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
    update public.coordination_loops
       set status = 'completed', outcome = 'confirmed', completed_at = now(), completed_clock = v_clock
     where id = v_loop;

  elsif old.status = 'confirming' and new.status = 'pending' then
    perform public.coordination_record_step(
      v_loop, new.nonprofit_id, 4::smallint, 'gated', 'volunteer_enquiries', new.id::text,
      null, true, jsonb_build_object('decision', 'reopened'), false);
  end if;

  return new;
end;
$$;

comment on function public.coordination_on_volunteer_enquiry() is
  'Opens the loop on INSERT (steps 1 and 2 resolved from the claim and the posting, step 3 the proposal) and records the decision transitions: pending to confirming or declined (step 4, the stamped member), confirming to confirmed (step 6, system, closes the loop), confirming back to pending (a cancelled confirmation, step 4 reopened).';

drop trigger if exists coordination_on_volunteer_enquiry_insert on public.volunteer_enquiries;
create trigger coordination_on_volunteer_enquiry_insert
  after insert on public.volunteer_enquiries
  for each row execute function public.coordination_on_volunteer_enquiry();
drop trigger if exists coordination_on_volunteer_enquiry_status on public.volunteer_enquiries;
create trigger coordination_on_volunteer_enquiry_status
  after update of status on public.volunteer_enquiries
  for each row
  when (old.status is distinct from new.status)
  execute function public.coordination_on_volunteer_enquiry();

create or replace function public.coordination_on_outbound_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop uuid;
begin
  select l.id into v_loop
    from public.coordination_loops l
   where l.proposal_table = 'volunteer_enquiries' and l.proposal_id = new.enquiry_id::text;
  if v_loop is null then
    return new;
  end if;

  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.coordination_record_step(
      v_loop, new.nonprofit_id, 5::smallint, 'approved', 'outbound_messages', new.id::text,
      new.approved_by, false,
      jsonb_build_object('approved_at', new.approved_at, 'kind', new.kind),
      false);

  elsif new.status = 'sent' and old.status is distinct from 'sent' then
    perform public.coordination_record_step(
      v_loop, new.nonprofit_id, 5::smallint, 'executed', 'outbound_messages', new.id::text,
      null, true,
      jsonb_build_object(
        'outcome', 'sent',
        'sent_at', new.sent_at,
        'provider_message_id', new.provenance #>> '{send,provider_message_id}',
        'recipient_source', new.provenance #>> '{send,recipient_source}',
        'message_class', new.provenance #>> '{send,message_class}'
      ),
      false);
    -- Step 6 follows in this transaction: the record updates because the
    -- action executed. The enquiry trigger records it and closes the loop.
    update public.volunteer_enquiries
       set status = 'confirmed'
     where id = new.enquiry_id and status = 'confirming';

  elsif new.status = 'failed' and old.status is distinct from 'failed' then
    perform public.coordination_record_step(
      v_loop, new.nonprofit_id, 5::smallint, 'executed', 'outbound_messages', new.id::text,
      null, true,
      jsonb_build_object('outcome', 'failed', 'detail', new.provenance #>> '{send,detail}'),
      false);
    update public.coordination_loops set outcome = 'failed' where id = v_loop and status = 'open';

  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.volunteer_enquiries
       set status = 'pending', decided_by = null, decided_at = null
     where id = new.enquiry_id and status = 'confirming';
  end if;

  return new;
end;
$$;

comment on function public.coordination_on_outbound_message() is
  'For a confirmation linked to an enquiry: approved records step 5 approved (the stamped human); sent records step 5 executed (system, with the provider message id from provenance.send) and confirms the enquiry, which records step 6 and closes the loop; failed records the failed execution and leaves the loop open; cancelled returns the enquiry to pending so the member can decide again.';

drop trigger if exists coordination_on_outbound_message_status on public.outbound_messages;
create trigger coordination_on_outbound_message_status
  after update of status on public.outbound_messages
  for each row
  when (new.enquiry_id is not null and old.status is distinct from new.status)
  execute function public.coordination_on_outbound_message();

-- ---------------------------------------------------------------------------
-- 6. The receipt
-- ---------------------------------------------------------------------------

create or replace function public.coordination_loop_receipt(p_loop_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loop     public.coordination_loops%rowtype;
  v_role     text;
  v_door     text;
  v_caller   uuid := auth.uid();
  v_present  text[];
  v_missing  text[];
  v_all      constant text[] := array['claimed', 'published', 'proposed', 'gated', 'approved', 'executed', 'recorded'];
  v_complete boolean;
begin
  select * into v_loop from public.coordination_loops where id = p_loop_id;
  if not found then
    raise exception 'No coordination loop %', p_loop_id using errcode = 'no_data_found';
  end if;

  select request_role, door into v_role, v_door from public.coordination_request_context();
  if coalesce(v_role, '') <> 'service_role'
     and not public.coordination_is_member(v_loop.nonprofit_id, v_caller) then
    raise exception 'The receipt is readable by active members of the organization.' using errcode = 'insufficient_privilege';
  end if;

  select coalesce(array_agg(distinct s.step), array[]::text[]) into v_present
    from public.coordination_loop_steps s where s.loop_id = p_loop_id;
  select coalesce(array_agg(x), array[]::text[]) into v_missing
    from unnest(v_all) x where not (x = any (v_present));
  v_complete := cardinality(v_missing) = 0 and v_loop.outcome = 'confirmed';

  return jsonb_build_object(
    'receipt_version', 1,
    'generated_at', now(),
    'generated_by', v_caller,
    'loop', jsonb_build_object(
      'id', v_loop.id, 'kind', v_loop.kind, 'status', v_loop.status, 'outcome', v_loop.outcome,
      'bypassed', v_loop.bypassed, 'platform_staff_acted', v_loop.platform_staff_acted,
      'opened_at', v_loop.opened_at, 'opened_clock', v_loop.opened_clock,
      'completed_at', v_loop.completed_at, 'completed_clock', v_loop.completed_clock,
      'proposal', jsonb_build_object('table', v_loop.proposal_table, 'id', v_loop.proposal_id)
    ),
    'organization', (
      select jsonb_build_object('id', n.id, 'name', n.name, 'ein', n.ein)
      from public.nonprofits n where n.id = v_loop.nonprofit_id
    ),
    'principal', jsonb_build_object(
      'proposer', (
        select jsonb_build_object('name', e.name, 'proposed_at', e.created_at)
        from public.volunteer_enquiries e
        where v_loop.proposal_table = 'volunteer_enquiries' and e.id::text = v_loop.proposal_id
      ),
      'decided_by', (
        select jsonb_build_object('id', p.id, 'name', p.full_name, 'decided_at', e.decided_at)
        from public.volunteer_enquiries e
        join public.profiles p on p.id = e.decided_by
        where v_loop.proposal_table = 'volunteer_enquiries' and e.id::text = v_loop.proposal_id
      ),
      'approved_by', (
        select jsonb_build_object('id', p.id, 'name', p.full_name, 'approved_at', m.approved_at)
        from public.outbound_messages m
        join public.profiles p on p.id = m.approved_by
        where m.enquiry_id::text = v_loop.proposal_id and m.deleted_at is null
        order by m.approved_at desc nulls last
        limit 1
      )
    ),
    'evidence', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'seq', s.seq, 'step', s.step,
        'object', jsonb_build_object('table', s.object_table, 'id', s.object_id),
        'principal_kind', s.principal_kind, 'actor_id', s.actor_id,
        'actor_is_platform_staff', s.actor_is_platform_staff,
        'request_role', s.request_role, 'door', s.door,
        'trail_event_id', s.trail_event_id, 'clock', s.clock,
        'recorded_at', s.recorded_at, 'detail', s.detail
      ) order by s.seq, s.recorded_at), '[]'::jsonb)
      from public.coordination_loop_steps s where s.loop_id = p_loop_id
    ),
    'policy', jsonb_build_object(
      'identity', 'JWT re-derived by the door on every transition',
      'authority', (
        select s.detail from public.coordination_loop_steps s
        where s.loop_id = p_loop_id and s.step = 'gated' order by s.recorded_at desc limit 1
      ),
      'consent', (
        select jsonb_build_object('outcome', s.detail ->> 'outcome', 'message_class', s.detail ->> 'message_class',
                                  'detail', s.detail ->> 'detail')
        from public.coordination_loop_steps s
        where s.loop_id = p_loop_id and s.step = 'executed' order by s.recorded_at desc limit 1
      )
    ),
    'action', (
      select jsonb_build_object('message_id', m.id, 'kind', m.kind, 'subject', m.subject, 'status', m.status,
                                'sent_at', m.sent_at,
                                'provider_message_id', m.provenance #>> '{send,provider_message_id}')
      from public.outbound_messages m
      where m.enquiry_id::text = v_loop.proposal_id and m.deleted_at is null
      order by m.created_at desc limit 1
    ),
    'outcome', (
      select jsonb_build_object('status', e.status, 'updated_at', e.updated_at)
      from public.volunteer_enquiries e
      where v_loop.proposal_table = 'volunteer_enquiries' and e.id::text = v_loop.proposal_id
    ),
    'completeness', jsonb_build_object(
      'steps_present', to_jsonb(v_present),
      'steps_missing', to_jsonb(v_missing),
      'complete', v_complete,
      'counts_toward_gate', v_complete and not v_loop.bypassed and not v_loop.platform_staff_acted
    )
  );
end;
$$;

comment on function public.coordination_loop_receipt(uuid) is
  'The portable receipt for one loop: principal, evidence, policy, action, outcome, completeness. Readable by an active member of the organization or the service role; anon has no execute. Carries the proposer''s name and never their email.';

-- ---------------------------------------------------------------------------
-- 7. Function grants: born-PUBLIC EXECUTE stripped, the receipt opened
-- ---------------------------------------------------------------------------

revoke all on function public.coordination_request_context() from public, anon, authenticated, service_role;
revoke all on function public.coordination_is_member(text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.coordination_is_platform_staff(uuid) from public, anon, authenticated, service_role;
revoke all on function public.coordination_principal_kind(text, uuid, boolean, text, text) from public, anon, authenticated, service_role;
revoke all on function public.coordination_record_step(uuid, text, smallint, text, text, text, uuid, boolean, jsonb, boolean) from public, anon, authenticated, service_role;
revoke all on function public.coordination_guard_ledger() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_volunteer_enquiry() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_outbound_message() from public, anon, authenticated, service_role;
revoke all on function public.coordination_loop_receipt(uuid) from public, anon;
grant execute on function public.coordination_loop_receipt(uuid) to authenticated, service_role;
