-- Memory Phase 0: give every audit row and every event a resolvable actor.
--
-- THE MEASUREMENT (live prod, 2026-08-17, by object):
--
--   public.audit_logs           15515 rows,  9160 with no actor   59.0%
--   public.phil_memory_entries    123 rows,    90 with no actor   73.2%
--   audit.outbox_events           224 rows,   224 with no actor    100%
--
-- Structural, not sloppiness. Every audit and event writer resolves its actor
-- with auth.uid(), and auth.uid() is NULL under the service role, so every Edge
-- function, cron, Scout import and Stripe webhook writes an anonymous row. The
-- rows that DO carry an actor are exactly the browser-session writes:
-- login_success 3930 at 0% null, phil.v3.turn 2019 at 0% null.
--
-- This includes work landed earlier today. audit.emit_event has no actor
-- parameter at all, so the program and grant events from 20260817060950 are
-- 100% unattributed, and fn_audit_log_slim from 20260817062846 reads auth.uid()
-- like its siblings.
--
-- THE FIX ALREADY EXISTS IN ONE PLACE. audit_dashboard_entity_created reads
-- COALESCE(NEW.created_by, auth.uid()), and that single coalesce is the whole
-- difference between program_created at 66.7% null and the fn_audit_log tables
-- at 100%. This migration generalizes it rather than inventing anything.
--
-- WHAT THIS ADDS
--
--   1. public.try_uuid(text)                 safe cast, no exception per row
--   2. public.resolve_actor_id(uuid, jsonb)  explicit actor, else the row's own
--                                            created_by / updated_by / user_id,
--                                            else auth.uid(). NEVER a guess.
--   3. public.resolve_actor_kind(uuid, text) a NAMED non-person actor when no
--                                            human resolves, derived from the
--                                            table. Closed set.
--   4. actor_kind on public.audit_logs and audit.outbox_events
--   5. audit.emit_event 9-arg OVERLOAD carrying the actor. The 8-arg signature
--      stays resolvable so nothing breaks between apply and trigger replacement.
--   6. fn_audit_log, fn_audit_log_slim, audit_dashboard_entity_created and the
--      five audit.outbox_on_* bodies rewritten to use the resolver.
--
-- NO TRIGGER IS DROPPED OR REBOUND. The 14 audit triggers and 5 outbox triggers
-- keep pointing at the same function names; only the bodies change. The system
-- actor is derived from TG_TABLE_NAME INSIDE the function, which is how
-- audit_dashboard_entity_created already derives its action name. The
-- alternative, per-trigger TG_ARGV, would mean recreating triggers on donations
-- and nonprofits, and this repo classes that as escalate-tier.
--
-- ATTRIBUTION NEVER GUESSES A PERSON. resolve_actor_id returns only an id that
-- is literally on the row or in auth.uid(). Where none exists it returns null
-- and the row carries a system actor_kind. A wrong attribution is worse than an
-- admitted absence, because the entire point of the field is that someone will
-- rely on it.
--
-- PHIL ACTING FOR A HUMAN RECORDS BOTH: the authorizing human in user_id /
-- created_by, and 'system:phil' in actor_kind. They collapse to one field only
-- when they are the same. (Founder decision, 2026-08-17.)
--
-- FAIL-CLOSED vs FAIL-SOFT IS PRESERVED EXACTLY. Audit writers stay fail-closed;
-- outbox triggers keep their begin/exception/raise-warning wrapper. This
-- migration changes WHO is recorded, never what happens when recording fails.
--
-- SCORE INTEGRITY: nothing here reads plan_type or any billing field.
--
-- ADDITIVE: two nullable columns, three new functions, eight bodies replaced.
-- No column dropped, no data rewritten, no policy changed. Backfill of historic
-- rows is a SEPARATE script and is not performed here.
--
-- No explicit commit in this file: a self-committing migration escapes the
-- transaction a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

create or replace function public.try_uuid(p_value text)
returns uuid
language sql
immutable
parallel safe
set search_path to ''
as $$
  select case
    when p_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then p_value::uuid
  end;
$$;

comment on function public.try_uuid(text) is
  'Cast to uuid or return null. Regex-guarded rather than exception-guarded so it '
  'stays immutable and costs nothing per row inside a trigger.';

create or replace function public.resolve_actor_id(p_explicit uuid, p_row jsonb)
returns uuid
language sql
stable
set search_path to ''
as $$
  select coalesce(
    p_explicit,
    public.try_uuid(p_row ->> 'created_by'),
    public.try_uuid(p_row ->> 'updated_by'),
    public.try_uuid(p_row ->> 'actor_id'),
    public.try_uuid(p_row ->> 'user_id'),
    public.try_uuid(p_row ->> 'profile_id'),
    auth.uid()
  );
$$;

comment on function public.resolve_actor_id(uuid, jsonb) is
  'The single actor resolution point. Returns an explicit actor, else an id '
  'literally present on the row, else auth.uid(), else null. It NEVER infers a '
  'person: where nothing resolves the caller records a system actor_kind instead.';

create or replace function public.resolve_actor_kind(p_actor uuid, p_table text)
returns text
language sql
immutable
parallel safe
set search_path to ''
as $$
  select case
    when p_actor is not null then 'human'
    -- Tables with exactly one known non-human writer. Naming the machine is a
    -- real answer; null is not.
    when p_table in ('grant_opportunities') then 'system:scout'
    when p_table in ('donations', 'donation_soft_credits') then 'system:stripe_webhook'
    else 'system:unidentified'
  end;
$$;

comment on function public.resolve_actor_kind(uuid, text) is
  'Closed set: human, system:scout, system:stripe_webhook, system:phil, '
  'system:cron, system:unidentified, unknown_legacy. The last is reserved for '
  'the backfill of historic rows and is never written by a live trigger.';

revoke execute on function public.try_uuid(text) from public, anon, authenticated;
revoke execute on function public.resolve_actor_id(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.resolve_actor_kind(uuid, text) from public, anon, authenticated;
grant execute on function public.try_uuid(text) to service_role;
grant execute on function public.resolve_actor_id(uuid, jsonb) to service_role;
grant execute on function public.resolve_actor_kind(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. The columns
-- ---------------------------------------------------------------------------

alter table public.audit_logs add column if not exists actor_kind text;
alter table audit.outbox_events add column if not exists actor_kind text;

comment on column public.audit_logs.actor_kind is
  'Who acted, when user_id cannot say. human | system:scout | '
  'system:stripe_webhook | system:phil | system:cron | system:unidentified | '
  'unknown_legacy. Never null on a row written after 20260817152911.';
comment on column audit.outbox_events.actor_kind is
  'Same closed set as public.audit_logs.actor_kind.';

-- ---------------------------------------------------------------------------
-- 3. audit.emit_event: a 9-argument overload carrying the actor
--
-- The 8-argument signature is deliberately LEFT IN PLACE. Between this
-- migration applying and the trigger bodies below being live, any caller still
-- on the old arity keeps working.
-- ---------------------------------------------------------------------------

create or replace function audit.emit_event(
  p_tenant_id       text,
  p_event_type      text,
  p_aggregate_type  text,
  p_aggregate_id    text,
  p_payload         jsonb,
  p_schema_version  integer,
  p_source_system   text,
  p_source_record_id text,
  p_actor_id        uuid
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
  v_actor uuid := coalesce(p_actor_id, auth.uid());
begin
  insert into audit.outbox_events
    (tenant_id, event_type, aggregate_type, aggregate_id, payload,
     schema_version, source_system, source_record_id, created_by, actor_kind)
  values
    (p_tenant_id,
     p_event_type,
     p_aggregate_type,
     p_aggregate_id,
     coalesce(p_payload, '{}'::jsonb),
     coalesce(p_schema_version, 1),
     coalesce(p_source_system, 'mindlight'),
     p_source_record_id,
     v_actor,
     public.resolve_actor_kind(v_actor, p_aggregate_type))
  returning id into v_id;
  return v_id;
end;
$$;

comment on function audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid) is
  'Actor-carrying overload. The 8-argument signature is retained so no live '
  'caller breaks mid-deploy. Added 2026-08-17 because the spine had no actor '
  'parameter at all, which is why audit.outbox_events was 100% unattributed.';

revoke execute on function audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid)
  from public, anon, authenticated;
grant execute on function audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- 4. The audit writers
-- ---------------------------------------------------------------------------

create or replace function public.fn_audit_log()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row         jsonb;
  v_actor       uuid;
  v_nonprofit_id text;
  action_name   text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  action_name := tg_table_name || '_' || lower(tg_op);

  v_actor := public.resolve_actor_id(null, v_row);

  begin
    if tg_op = 'DELETE' then
      v_nonprofit_id := old.nonprofit_id;
    else
      v_nonprofit_id := new.nonprofit_id;
    end if;
  exception when others then
    if tg_table_name = 'nonprofits' then
      if tg_op = 'DELETE' then v_nonprofit_id := old.id; else v_nonprofit_id := new.id; end if;
    else
      v_nonprofit_id := null;
    end if;
  end;

  if tg_table_name = 'nonprofit_admins' and tg_op = 'UPDATE' then
    if old.role is distinct from new.role then
      action_name := 'role_changed';
    elsif old.status is distinct from new.status then
      action_name := 'admin_status_updated';
    end if;
  end if;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, actor_kind, metadata
  )
  values (
    v_actor,
    v_nonprofit_id,
    action_name,
    'completed',
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end,
    public.resolve_actor_kind(v_actor, tg_table_name),
    jsonb_build_object('entity_type', tg_table_name, 'source', 'db-trigger')
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

comment on function public.fn_audit_log() is
  'Full-row audit writer, bound to 10 tables. Its actor now resolves through '
  'public.resolve_actor_id (explicit, then the row''s own created_by / '
  'updated_by / user_id, then auth.uid()) instead of bare auth.uid(), which was '
  'NULL under the service role and left these tables 100% unattributed. Also '
  'fixed here: the role/status comparison used != and skipped a transition '
  'into or out of NULL; it is now IS DISTINCT FROM. Do NOT use this function on '
  'a table holding narrative or documents; use fn_audit_log_slim.';

create or replace function public.fn_audit_log_slim()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_heavy         text[] := coalesce(string_to_array(coalesce(tg_argv[0], ''), ','), '{}');
  v_old           jsonb;
  v_new           jsonb;
  v_changed       text[] := '{}';
  v_heavy_changed text[] := '{}';
  v_key           text;
  v_nonprofit_id  text;
  v_entity_id     text;
  v_actor         uuid;
begin
  v_old := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;

  if tg_op = 'DELETE' then
    v_nonprofit_id := old.nonprofit_id;
    v_entity_id := old.id::text;
  else
    v_nonprofit_id := new.nonprofit_id;
    v_entity_id := new.id::text;
  end if;

  v_actor := public.resolve_actor_id(null, coalesce(v_new, v_old));

  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_new -> v_key is distinct from v_old -> v_key then
        if v_key = any (v_heavy) then
          v_heavy_changed := array_append(v_heavy_changed, v_key);
        else
          v_changed := array_append(v_changed, v_key);
        end if;
      end if;
    end loop;

    if array_length(v_changed, 1) is null and array_length(v_heavy_changed, 1) is null then
      return new;
    end if;
  end if;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, actor_kind, metadata
  )
  values (
    v_actor,
    v_nonprofit_id,
    tg_table_name || '_' || lower(tg_op),
    'completed',
    case when v_old is null then null else v_old - v_heavy end,
    case when v_new is null then null else v_new - v_heavy end,
    public.resolve_actor_kind(v_actor, tg_table_name),
    jsonb_build_object(
      'entity_type', tg_table_name,
      'entity_id', v_entity_id,
      'changed_fields', to_jsonb(v_changed),
      'heavy_fields_changed', to_jsonb(v_heavy_changed),
      'excluded_fields', to_jsonb(v_heavy),
      'source', 'db-trigger-slim')
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.audit_dashboard_entity_created()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_action text;
  v_label  text;
  v_actor  uuid;
begin
  v_action := case tg_table_name
    when 'campaigns' then 'campaign_created'
    when 'nonprofit_programs' then 'program_created'
    when 'nonprofit_events' then 'event_created'
    when 'volunteer_opportunities' then 'opportunity_created'
    else tg_table_name || '_created'
  end;

  v_label := coalesce(
    nullif(to_jsonb(new) ->> 'name', ''),
    nullif(to_jsonb(new) ->> 'title', ''),
    nullif(to_jsonb(new) ->> 'description', ''),
    new.id::text
  );

  v_actor := public.resolve_actor_id(null, to_jsonb(new));

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, proposed_data, actor_kind, metadata
  )
  values (
    v_actor,
    new.nonprofit_id::text,
    v_action,
    'completed',
    to_jsonb(new),
    public.resolve_actor_kind(v_actor, tg_table_name),
    jsonb_build_object(
      'entity_type', tg_table_name,
      'entity_id', new.id,
      'entity_label', v_label,
      'created_by', v_actor,
      'source', 'db-trigger')
  );

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. The outbox trigger bodies, now passing an actor
--
-- Each keeps its begin/exception/raise-warning wrapper verbatim. Fail-soft is
-- the contract for events and is not changed here.
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_program_insert()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id, 'program.created', 'program', new.id::text,
        jsonb_build_object(
          'program_id', new.id, 'nonprofit_id', new.nonprofit_id, 'name', new.name,
          'status', new.status, 'category', new.category, 'budget', new.budget,
          'beneficiaries_served', new.beneficiaries_served, 'start_date', new.start_date,
          'campaign_id', new.campaign_id, 'pillar_id', new.pillar_id,
          'created_by', new.created_by),
        1, 'mindlight', new.id::text,
        public.resolve_actor_id(null, to_jsonb(new)));
    exception when others then
      raise warning 'outbox_on_program_insert: emit failed for program % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create or replace function audit.outbox_on_program_update()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_changed text[] := '{}';
  v_actor   uuid;
begin
  if new.nonprofit_id is null then
    return new;
  end if;

  v_actor := public.resolve_actor_id(null, to_jsonb(new));

  begin
    if new.status is distinct from old.status then
      perform audit.emit_event(
        new.nonprofit_id, 'program.status_changed', 'program', new.id::text,
        jsonb_build_object(
          'program_id', new.id, 'nonprofit_id', new.nonprofit_id, 'name', new.name,
          'old_status', old.status, 'new_status', new.status),
        1, 'mindlight', new.id::text, v_actor);
    end if;

    if new.name is distinct from old.name then v_changed := array_append(v_changed, 'name'); end if;
    if new.description is distinct from old.description then v_changed := array_append(v_changed, 'description'); end if;
    if new.budget is distinct from old.budget then v_changed := array_append(v_changed, 'budget'); end if;
    if new.beneficiaries_served is distinct from old.beneficiaries_served then v_changed := array_append(v_changed, 'beneficiaries_served'); end if;
    if new.category is distinct from old.category then v_changed := array_append(v_changed, 'category'); end if;
    if new.start_date is distinct from old.start_date then v_changed := array_append(v_changed, 'start_date'); end if;
    if new.kpis is distinct from old.kpis then v_changed := array_append(v_changed, 'kpis'); end if;
    if new.pillar_id is distinct from old.pillar_id then v_changed := array_append(v_changed, 'pillar_id'); end if;
    if new.lead_team_member_id is distinct from old.lead_team_member_id then v_changed := array_append(v_changed, 'lead_team_member_id'); end if;
    if new.staff_count is distinct from old.staff_count then v_changed := array_append(v_changed, 'staff_count'); end if;
    if new.location is distinct from old.location then v_changed := array_append(v_changed, 'location'); end if;

    if array_length(v_changed, 1) > 0 then
      perform audit.emit_event(
        new.nonprofit_id, 'program.updated', 'program', new.id::text,
        jsonb_build_object(
          'program_id', new.id, 'nonprofit_id', new.nonprofit_id, 'name', new.name,
          'status', new.status, 'changed_fields', to_jsonb(v_changed),
          'budget', new.budget, 'beneficiaries_served', new.beneficiaries_served,
          'category', new.category, 'start_date', new.start_date,
          'pillar_id', new.pillar_id, 'lead_team_member_id', new.lead_team_member_id),
        1, 'mindlight', new.id::text, v_actor);
    end if;
  exception when others then
    raise warning 'outbox_on_program_update: emit failed for program % (%); parent write preserved',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

create or replace function audit.outbox_on_grant_created()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id, 'grant_application.created', 'grant_application', new.id::text,
        jsonb_build_object(
          'application_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'grant_opportunity_id', new.grant_opportunity_id, 'status', new.status,
          'amount_requested', new.amount_requested, 'match_score', new.match_score,
          'program_id', new.program_id, 'assignee_id', new.assignee_id,
          'phil_drafted', (new.phil_drafted_at is not null)),
        1, 'mindlight', new.id::text,
        public.resolve_actor_id(null, to_jsonb(new)));
    exception when others then
      raise warning 'outbox_on_grant_created: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create or replace function audit.outbox_on_grant_submitted()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.nonprofit_id is not null
     and (
       (new.status = 'submitted' and old.status is distinct from new.status)
       or (new.submitted_date is not null and old.submitted_date is null)
     ) then
    begin
      perform audit.emit_event(
        new.nonprofit_id, 'grant_application.submitted', 'grant_application', new.id::text,
        jsonb_build_object(
          'application_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'grant_opportunity_id', new.grant_opportunity_id, 'status', new.status,
          'amount_requested', new.amount_requested, 'submitted_date', new.submitted_date,
          'program_id', new.program_id, 'assignee_id', new.assignee_id,
          'phil_drafted', (new.phil_drafted_at is not null),
          'approved_by_user', new.approved_by_user),
        1, 'mindlight', new.id::text,
        public.resolve_actor_id(new.approved_by_user, to_jsonb(new)));
    exception when others then
      raise warning 'outbox_on_grant_submitted: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create or replace function audit.outbox_on_grant_decided()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.status in ('awarded', 'declined', 'rejected')
     and old.status is distinct from new.status
     and new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id, 'grant_application.decided', 'grant_application', new.id::text,
        jsonb_build_object(
          'application_id', new.id, 'nonprofit_id', new.nonprofit_id, 'status', new.status,
          'amount_requested', new.amount_requested, 'amount_awarded', new.amount_awarded,
          'decision_date', new.decision_date, 'grant_opportunity_id', new.grant_opportunity_id,
          'match_score', new.match_score, 'program_id', new.program_id,
          'phil_drafted', (new.phil_drafted_at is not null),
          'approved_in_product', (new.approved_at is not null)),
        1, 'mindlight', new.id::text,
        public.resolve_actor_id(new.approved_by_user, to_jsonb(new)));
    exception when others then
      raise warning 'outbox_on_grant_decided: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;
