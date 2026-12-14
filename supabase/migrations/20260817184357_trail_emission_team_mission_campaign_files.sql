-- Memory Phase 1a: finish the Trail.
--
-- The outbox now carries donations, programs and grant applications. The rest
-- of what a nonprofit's institutional memory is made of still emits nothing:
-- who joined and left, what the org said about itself, which campaigns ran, and
-- what documents arrived.
--
-- Live counts 2026-08-17: nonprofit_team 44, mission_ledger_revisions 31,
-- campaigns 8, workspace_files 31. Small today, and that is the point: the
-- Trail is only worth reading once it has been accumulating.
--
-- THE TRAP THIS MIGRATION IS BUILT AROUND
--
-- `public.nonprofit_team.profile_id` is the SUBJECT of the change, not the
-- actor. `public.resolve_actor_id` checks a row's `profile_id` key, so calling
-- it with the whole team row would attribute "Maria was made an admin" to
-- Maria, no matter who actually did it. Attributing an action to the person it
-- was done TO is worse than recording no actor at all, because it reads as
-- fact.
--
-- So the team triggers resolve the actor from an EMPTY object, which limits
-- resolution to auth.uid(), and carry `subject_profile_id` in the payload. The
-- subject and the actor are separate fields and never collapse.
--
-- The other three tables genuinely name their actor and are passed normally:
--   mission_ledger_revisions.actor_id   the reviser
--   campaigns.created_by                the creator
--   workspace_files.uploaded_by         the uploader
--
-- WHAT THIS ADDS
--
--   team.member_joined        INSERT on nonprofit_team
--   team.role_changed         UPDATE, role transition
--   team.status_changed       UPDATE, status transition (departures live here)
--   team.member_removed       DELETE
--   mission.revised           INSERT on mission_ledger_revisions
--   campaign.created          INSERT on campaigns
--   campaign.status_changed   UPDATE, status transition
--   file.uploaded             INSERT on workspace_files
--   file.deleted              UPDATE, deleted_at first set (soft delete)
--
-- Every emit carries an actor through the 9-argument audit.emit_event added by
-- 20260817152911, so these events are attributed from birth rather than
-- backfilled later.
--
-- FAIL-SOFT, matching every other outbox trigger: each emit is wrapped in
-- begin/exception/raise warning. A broken outbox never blocks a team change, a
-- mission edit, a campaign, or an upload.
--
-- NO EXISTING TRIGGER IS TOUCHED. campaigns keeps
-- audit_campaign_created_after_insert (which writes the audit row);
-- mission_ledger_revisions has no triggers at all today.
--
-- TENANT SAFETY: tenant_id is always the row's own nonprofit_id.
-- SCORE INTEGRITY: no billing field is read.
-- ADDITIVE: four new trigger functions, nine event types, no schema change.
--
-- No explicit commit in this file: a self-committing migration escapes the
-- transaction a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. Team lifecycle
--
-- Actor resolution deliberately passes '{}'::jsonb. See the header: the row's
-- profile_id is the SUBJECT and must never be mistaken for the actor.
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_team_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_row     record;
  v_actor   uuid;
  v_type    text;
  v_payload jsonb;
begin
  if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
  if v_row.nonprofit_id is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  -- Empty object on purpose: resolution stops at auth.uid() and can never
  -- reach the subject's own profile_id.
  v_actor := public.resolve_actor_id(null, '{}'::jsonb);

  begin
    if tg_op = 'INSERT' then
      v_type := 'team.member_joined';
    elsif tg_op = 'DELETE' then
      v_type := 'team.member_removed';
    elsif new.role is distinct from old.role then
      v_type := 'team.role_changed';
    elsif new.status is distinct from old.status then
      v_type := 'team.status_changed';
    else
      return new;
    end if;

    v_payload := jsonb_build_object(
      'team_member_id', v_row.id,
      'nonprofit_id', v_row.nonprofit_id,
      -- The person the change is ABOUT. Never the actor.
      'subject_profile_id', v_row.profile_id,
      'subject_name', v_row.full_name,
      'role', v_row.role,
      'status', v_row.status,
      'job_title', v_row.job_title,
      'department', v_row.department);

    if tg_op = 'UPDATE' then
      v_payload := v_payload || jsonb_build_object(
        'old_role', old.role,
        'old_status', old.status);
    end if;

    perform audit.emit_event(
      v_row.nonprofit_id, v_type, 'team_member', v_row.id::text,
      v_payload, 1, 'mindlight', v_row.id::text, v_actor);
  exception when others then
    raise warning 'outbox_on_team_change: emit failed for team member % (%); parent write preserved',
      v_row.id, sqlerrm;
  end;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

comment on function audit.outbox_on_team_change() is
  'Emits team.member_joined / role_changed / status_changed / member_removed. '
  'The actor is resolved from an EMPTY object so it can only come from '
  'auth.uid(): nonprofit_team.profile_id is the SUBJECT of the change and '
  'attributing the change to the person it was made about would be a confident '
  'falsehood. Subject rides the payload as subject_profile_id. Fail-soft.';

drop trigger if exists trg_outbox_team_change on public.nonprofit_team;
create trigger trg_outbox_team_change
  after insert or update or delete on public.nonprofit_team
  for each row execute function audit.outbox_on_team_change();

-- ---------------------------------------------------------------------------
-- 2. Mission ledger revisions
--
-- This table is already append-only and already carries actor_id / actor_kind /
-- source_system, so it is the one place where the actor needs no recovery.
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_mission_revised()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id, 'mission.revised', 'mission_section', new.id::text,
        jsonb_build_object(
          'revision_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'section', new.section,
          'entity_id', new.entity_id,
          'operation', new.operation,
          'reason', new.reason,
          -- The before/after states are NOT copied. They can be large, they
          -- already live on this row, and the revision id points straight at
          -- them. Same discipline as fn_audit_log_slim.
          'has_before_state', (new.before_state is not null),
          'has_after_state', (new.after_state is not null)),
        1, coalesce(new.source_system, 'mindlight'), new.id::text,
        new.actor_id);
    exception when others then
      raise warning 'outbox_on_mission_revised: emit failed for revision % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_mission_revised() is
  'Emits mission.revised on every append to public.mission_ledger_revisions. '
  'Uses the row''s own actor_id, which this table already carries. before_state '
  'and after_state are deliberately NOT copied into the payload: they are large '
  'and the revision id already points at them. Fail-soft.';

drop trigger if exists trg_outbox_mission_revised on public.mission_ledger_revisions;
create trigger trg_outbox_mission_revised
  after insert on public.mission_ledger_revisions
  for each row execute function audit.outbox_on_mission_revised();

-- ---------------------------------------------------------------------------
-- 3. Campaign lifecycle
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_campaign_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_actor uuid;
begin
  if new.nonprofit_id is null then
    return new;
  end if;

  v_actor := public.resolve_actor_id(null, to_jsonb(new));

  begin
    if tg_op = 'INSERT' then
      perform audit.emit_event(
        new.nonprofit_id, 'campaign.created', 'campaign', new.id::text,
        jsonb_build_object(
          'campaign_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'name', new.name, 'status', new.status, 'goal', new.goal,
          'campaign_type', new.campaign_type, 'start_date', new.start_date,
          'end_date', new.end_date, 'program_id', new.program_id,
          'restriction', new.restriction),
        1, 'mindlight', new.id::text, v_actor);
    elsif new.status is distinct from old.status then
      perform audit.emit_event(
        new.nonprofit_id, 'campaign.status_changed', 'campaign', new.id::text,
        jsonb_build_object(
          'campaign_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'name', new.name, 'old_status', old.status, 'new_status', new.status,
          'goal', new.goal, 'raised', new.raised),
        1, 'mindlight', new.id::text, v_actor);
    end if;
  exception when others then
    raise warning 'outbox_on_campaign_change: emit failed for campaign % (%); parent write preserved',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

comment on function audit.outbox_on_campaign_change() is
  'Emits campaign.created and campaign.status_changed. Does NOT emit on every '
  'field edit: `raised` moves on every donation and would flood the Trail with '
  'rows that donation.created already covers. Fail-soft.';

drop trigger if exists trg_outbox_campaign_change on public.campaigns;
create trigger trg_outbox_campaign_change
  after insert or update on public.campaigns
  for each row execute function audit.outbox_on_campaign_change();

-- ---------------------------------------------------------------------------
-- 4. Files
--
-- Soft delete only: workspace_files carries deleted_at, so a removal is an
-- UPDATE that first sets it, not a DELETE.
-- ---------------------------------------------------------------------------

create or replace function audit.outbox_on_workspace_file()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_actor uuid;
begin
  if new.nonprofit_id is null then
    return new;
  end if;

  v_actor := public.resolve_actor_id(new.uploaded_by, to_jsonb(new));

  begin
    if tg_op = 'INSERT' then
      perform audit.emit_event(
        new.nonprofit_id, 'file.uploaded', 'workspace_file', new.id::text,
        jsonb_build_object(
          'file_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'title', new.title, 'mime_type', new.mime_type,
          'file_size_bytes', new.file_size_bytes, 'discipline', new.discipline,
          'folder', new.folder, 'uploaded_by', new.uploaded_by,
          -- The storage path is a location, not content. No file body, no
          -- signed URL, and never the public_url, which can outlive the ACL.
          'storage_bucket', new.storage_bucket),
        1, coalesce(new.source_system, 'mindlight'), new.id::text, v_actor);
    elsif new.deleted_at is not null and old.deleted_at is null then
      perform audit.emit_event(
        new.nonprofit_id, 'file.deleted', 'workspace_file', new.id::text,
        jsonb_build_object(
          'file_id', new.id, 'nonprofit_id', new.nonprofit_id,
          'title', new.title, 'deleted_at', new.deleted_at),
        1, coalesce(new.source_system, 'mindlight'), new.id::text, v_actor);
    end if;
  exception when others then
    raise warning 'outbox_on_workspace_file: emit failed for file % (%); parent write preserved',
      new.id, sqlerrm;
  end;

  return new;
end;
$$;

comment on function audit.outbox_on_workspace_file() is
  'Emits file.uploaded and file.deleted (soft delete, deleted_at first set). '
  'Carries metadata only: no file body, no signed URL, and not public_url, '
  'which can outlive the access control that produced it. Fail-soft.';

drop trigger if exists trg_outbox_workspace_file on public.workspace_files;
create trigger trg_outbox_workspace_file
  after insert or update on public.workspace_files
  for each row execute function audit.outbox_on_workspace_file();
