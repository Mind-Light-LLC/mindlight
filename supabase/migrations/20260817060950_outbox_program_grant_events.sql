-- Extend the outbox event spine to program and grant-application lifecycle.
--
-- The spine (audit.emit_event, the retry lease, the reaction idempotency
-- ledger, the dead-letter view, the service-role dispatcher RPCs) shipped in
-- 20260610120100 and is live and correct. It has never been connected to the
-- work an organization actually does. Introspected 2026-08-17, the outbox holds
-- exactly three event types and has emitted nothing since 2026-07-30:
--
--   donation.created                        222   newest 2026-07-30
--   phil_work_item.executed                   1   newest 2026-06-23
--   system.warehouse_foundation_initialized   1   newest 2026-05-04
--
-- This migration adds the program half, and repairs the grant half.
--
-- WHY THIS MATTERS BEYOND THE OUTBOX: memory consolidation reads conversations,
-- so an org that does not chat has no memory. Programs and grants are where a
-- nonprofit's institutional knowledge actually accumulates. These events are the
-- substrate a work-derived memory reads instead of the chat log.
--
-- WHAT THIS ADDS
--
--   1. audit.outbox_on_program_insert  -> program.created
--   2. audit.outbox_on_program_update  -> program.status_changed (status only)
--                                      -> program.updated (material fields)
--   3. audit.outbox_on_grant_created   -> grant_application.created
--   4. audit.outbox_on_grant_submitted -> grant_application.submitted
--
-- WHAT THIS REPAIRS
--
--   5. audit.outbox_on_grant_decided already exists live (20260717120000, and
--      again in 20260730065805). Its guard requires phil_drafted_at IS NOT NULL
--      AND approved_at IS NOT NULL, so a grant a HUMAN wrote and a HUMAN
--      approved emits nothing on decision. That is the same "only when Phil did
--      it" gap the audit log has. Both predicates are dropped here.
--
--      Blast radius is zero: at probe time no application in the database has
--      reached 'awarded', 'declined' or 'rejected' (count = 0), so widening the
--      guard cannot replay history. Forward behaviour only.
--
--      CREATE OR REPLACE keeps the existing trg_outbox_grant_decided binding,
--      so no live trigger is dropped or recreated.
--
-- CORE SAFETY PROPERTY (mirrors 20260610120100 exactly): every trigger body
-- wraps its emit in BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE WARNING ... END.
-- A broken outbox degrades to missing events plus pg warnings. It NEVER rolls
-- back or slows a program edit or a grant submission.
--
-- SCORE INTEGRITY: nothing here reads plan_type or any billing field. Emission
-- is tier-blind and payment-blind by construction.
--
-- TENANT SAFETY: tenant_id is always NEW.nonprofit_id read off the row being
-- written. It is never derived from a session, a JWT claim, or model output.
--
-- ADDITIVE: no column is dropped, no data is rewritten, no policy changes, no
-- grant changes. Every object is created with IF NOT EXISTS or OR REPLACE.
--
-- NOTE the table is public.nonprofit_programs. public.programs does not exist.
--
-- No explicit commit in this file: a self-committing migration escapes the
-- transaction a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. program.created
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
        new.nonprofit_id,
        'program.created',
        'program',
        new.id::text,
        jsonb_build_object(
          'program_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'name', new.name,
          'status', new.status,
          'category', new.category,
          'budget', new.budget,
          'beneficiaries_served', new.beneficiaries_served,
          'start_date', new.start_date,
          'campaign_id', new.campaign_id,
          'pillar_id', new.pillar_id,
          'created_by', new.created_by),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_program_insert: emit failed for program % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_program_insert() is
  'AFTER INSERT on public.nonprofit_programs: emits program.created into the '
  'outbox in the same transaction. Fail-soft: a failed emit warns and preserves '
  'the parent write.';

drop trigger if exists trg_outbox_program_created on public.nonprofit_programs;
create trigger trg_outbox_program_created
  after insert on public.nonprofit_programs
  for each row execute function audit.outbox_on_program_insert();

-- ---------------------------------------------------------------------------
-- 2. program.status_changed + program.updated
--
-- Two events, not one. A status transition is the thing a reader cares about
-- (a program launched, paused, ended) and deserves its own type. Everything
-- else material collapses into program.updated, carrying ONLY the field names
-- that changed plus the new values, so a consumer can decide what is worth
-- remembering without diffing the whole row.
--
-- Deliberately NOT material: updated_at, cover_image_url, color,
-- workspace_config. Those churn on cosmetic edits and would drown the signal.
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_program_update()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_changed text[] := '{}';
  v_payload jsonb;
begin
  if new.nonprofit_id is null then
    return new;
  end if;

  begin
    if new.status is distinct from old.status then
      perform audit.emit_event(
        new.nonprofit_id,
        'program.status_changed',
        'program',
        new.id::text,
        jsonb_build_object(
          'program_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'name', new.name,
          'old_status', old.status,
          'new_status', new.status),
        1,
        'mindlight',
        new.id::text);
    end if;

    if new.name is distinct from old.name then
      v_changed := array_append(v_changed, 'name');
    end if;
    if new.description is distinct from old.description then
      v_changed := array_append(v_changed, 'description');
    end if;
    if new.budget is distinct from old.budget then
      v_changed := array_append(v_changed, 'budget');
    end if;
    if new.beneficiaries_served is distinct from old.beneficiaries_served then
      v_changed := array_append(v_changed, 'beneficiaries_served');
    end if;
    if new.category is distinct from old.category then
      v_changed := array_append(v_changed, 'category');
    end if;
    if new.start_date is distinct from old.start_date then
      v_changed := array_append(v_changed, 'start_date');
    end if;
    if new.kpis is distinct from old.kpis then
      v_changed := array_append(v_changed, 'kpis');
    end if;
    if new.pillar_id is distinct from old.pillar_id then
      v_changed := array_append(v_changed, 'pillar_id');
    end if;
    if new.lead_team_member_id is distinct from old.lead_team_member_id then
      v_changed := array_append(v_changed, 'lead_team_member_id');
    end if;
    if new.staff_count is distinct from old.staff_count then
      v_changed := array_append(v_changed, 'staff_count');
    end if;
    if new.location is distinct from old.location then
      v_changed := array_append(v_changed, 'location');
    end if;

    if array_length(v_changed, 1) > 0 then
      v_payload := jsonb_build_object(
        'program_id', new.id,
        'nonprofit_id', new.nonprofit_id,
        'name', new.name,
        'status', new.status,
        'changed_fields', to_jsonb(v_changed),
        'budget', new.budget,
        'beneficiaries_served', new.beneficiaries_served,
        'category', new.category,
        'start_date', new.start_date,
        'pillar_id', new.pillar_id,
        'lead_team_member_id', new.lead_team_member_id);

      perform audit.emit_event(
        new.nonprofit_id,
        'program.updated',
        'program',
        new.id::text,
        v_payload,
        1,
        'mindlight',
        new.id::text);
    end if;
  exception when others then
    raise warning 'outbox_on_program_update: emit failed for program % (%); parent write preserved',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

comment on function audit.outbox_on_program_update() is
  'AFTER UPDATE on public.nonprofit_programs: emits program.status_changed on a '
  'status transition and program.updated when a MATERIAL field changes, '
  'carrying changed_fields. Cosmetic churn (updated_at, cover_image_url, color, '
  'workspace_config) is deliberately excluded. Fail-soft.';

drop trigger if exists trg_outbox_program_updated on public.nonprofit_programs;
create trigger trg_outbox_program_updated
  after update on public.nonprofit_programs
  for each row execute function audit.outbox_on_program_update();

-- ---------------------------------------------------------------------------
-- 3. grant_application.created
-- ---------------------------------------------------------------------------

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
        new.nonprofit_id,
        'grant_application.created',
        'grant_application',
        new.id::text,
        jsonb_build_object(
          'application_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'grant_opportunity_id', new.grant_opportunity_id,
          'status', new.status,
          'amount_requested', new.amount_requested,
          'match_score', new.match_score,
          'program_id', new.program_id,
          'assignee_id', new.assignee_id,
          -- Provenance: whether Phil drafted this is a FACT ABOUT the
          -- application, never a condition on whether it is worth emitting.
          'phil_drafted', (new.phil_drafted_at is not null)),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_grant_created: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_grant_created() is
  'AFTER INSERT on public.nonprofit_grant_applications: emits '
  'grant_application.created. Human-authored and Phil-drafted applications both '
  'emit; phil_drafted rides the payload as provenance, not as a gate. Fail-soft.';

drop trigger if exists trg_outbox_grant_created on public.nonprofit_grant_applications;
create trigger trg_outbox_grant_created
  after insert on public.nonprofit_grant_applications
  for each row execute function audit.outbox_on_grant_created();

-- ---------------------------------------------------------------------------
-- 4. grant_application.submitted
--
-- Fires on the transition INTO a submitted state, detected either by the status
-- column or by submitted_date being stamped, because both paths exist in the
-- product and neither is reliably the one used.
-- ---------------------------------------------------------------------------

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
        new.nonprofit_id,
        'grant_application.submitted',
        'grant_application',
        new.id::text,
        jsonb_build_object(
          'application_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'grant_opportunity_id', new.grant_opportunity_id,
          'status', new.status,
          'amount_requested', new.amount_requested,
          'submitted_date', new.submitted_date,
          'program_id', new.program_id,
          'assignee_id', new.assignee_id,
          'phil_drafted', (new.phil_drafted_at is not null),
          'approved_by_user', new.approved_by_user),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_grant_submitted: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_grant_submitted() is
  'AFTER UPDATE on public.nonprofit_grant_applications: emits '
  'grant_application.submitted on the transition into submitted, detected by '
  'status OR by submitted_date first being stamped. Fail-soft.';

drop trigger if exists trg_outbox_grant_submitted on public.nonprofit_grant_applications;
create trigger trg_outbox_grant_submitted
  after update on public.nonprofit_grant_applications
  for each row execute function audit.outbox_on_grant_submitted();

-- ---------------------------------------------------------------------------
-- 5. REPAIR grant_application.decided: drop the Phil-only guard
--
-- Was (live, from 20260717120000 / 20260730065805):
--     and new.phil_drafted_at is not null
--     and new.approved_at is not null
--
-- Those two predicates mean a grant a human wrote and a human approved emits
-- nothing when it is won or lost, which is the single most valuable event a
-- nonprofit produces. Both are dropped. Whether Phil drafted it and whether it
-- was approved in-product now ride the PAYLOAD as provenance.
--
-- CREATE OR REPLACE only. The existing trg_outbox_grant_decided binding on
-- public.nonprofit_grant_applications is left in place and untouched.
-- ---------------------------------------------------------------------------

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
        new.nonprofit_id,
        'grant_application.decided',
        'grant_application',
        new.id::text,
        jsonb_build_object(
          'application_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'status', new.status,
          'amount_requested', new.amount_requested,
          'amount_awarded', new.amount_awarded,
          'decision_date', new.decision_date,
          'grant_opportunity_id', new.grant_opportunity_id,
          'match_score', new.match_score,
          'program_id', new.program_id,
          'phil_drafted', (new.phil_drafted_at is not null),
          'approved_in_product', (new.approved_at is not null)),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_grant_decided: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_grant_decided() is
  'AFTER UPDATE on public.nonprofit_grant_applications: emits '
  'grant_application.decided on a transition into awarded/declined/rejected. '
  'Widened 2026-08-17: the original guard also required phil_drafted_at and '
  'approved_at, so a human-written, human-approved grant emitted nothing on the '
  'outcome. Both now ride the payload as provenance instead of gating emission. '
  'Fail-soft.';

-- ---------------------------------------------------------------------------
-- REVOKE EXECUTE from the browser roles (defense in depth).
--
-- Added 2026-08-17, before this file was ever applied. These five are SECURITY
-- DEFINER and Postgres grants EXECUTE on a new function to PUBLIC by default.
--
-- Unlike public.fn_audit_log_slim() in 20260817062846, these are NOT reachable
-- today: verified on prod 2026-08-17, neither anon nor authenticated holds
-- USAGE on the `audit` schema, so the PUBLIC grant resolves to nothing and
-- SEC-02 (which scopes to `public`) does not count them either.
--
-- Revoked anyway. The safety argument above rests on a property of a DIFFERENT
-- object, the schema's USAGE grant, and a single future `grant usage on schema
-- audit` made for an unrelated reason would silently expose all five at once.
-- Naming the grant here means that change cannot compose into an exposure.
revoke all on function audit.outbox_on_program_insert() from public, anon, authenticated;
revoke all on function audit.outbox_on_program_update() from public, anon, authenticated;
revoke all on function audit.outbox_on_grant_created() from public, anon, authenticated;
revoke all on function audit.outbox_on_grant_submitted() from public, anon, authenticated;
revoke all on function audit.outbox_on_grant_decided() from public, anon, authenticated;
