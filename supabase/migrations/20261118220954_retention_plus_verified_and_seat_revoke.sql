-- 20261118220954_retention_plus_verified_and_seat_revoke.sql
--
-- Wave 0 Security Cell S05:
--   Part A: Complete public.retention_policies vocabulary for 'plus' (matches
--           'free' per founder decision 2026-11-18: 180d assistant chat logs,
--           90d analytics_events, 7d temporary_files), 'verified' and
--           'verified_partner' (matching 'enterprise': 3650d chat/analytics,
--           90d temporary_files), and canonical 'temporary_files' rows across
--           'free' (7d), 'pro' (30d), and 'enterprise' (90d).
--   Part B: Extend public.run_scheduled_cleanup() to read 'temporary_files'
--           policies and record overdue storage.objects counts in
--           public.cleanup_audit_log as 'temporary_files_overdue' (physical
--           Storage API deletion runs in storage-cleanup because
--           storage.protect_delete blocks direct SQL DELETE on storage.objects).
--   Part C: Close active public.phil_conversations threads immediately when a
--           public.nonprofit_team seat leaves 'active' or is deleted.
--
-- Additive and idempotent. Does not touch RLS on profiles, donors, or financials.

-- ===========================================================================
-- PART A. Complete public.retention_policies plan and data_type vocabulary
-- ===========================================================================

insert into public.retention_policies (plan_type, data_type, retention_days, max_storage_mb, is_active)
values
  ('plus', 'phil_conversations', 180, null, true),
  ('plus', 'phil_turns', 180, null, true),
  ('plus', 'chat_attachments', 180, 1024, true),
  ('plus', 'analytics_events', 90, null, true),
  ('plus', 'temporary_files', 7, 512, true),
  ('verified', 'phil_conversations', 3650, null, true),
  ('verified_partner', 'phil_conversations', 3650, null, true),
  ('verified', 'phil_turns', 3650, null, true),
  ('verified_partner', 'phil_turns', 3650, null, true),
  ('verified', 'chat_attachments', 3650, null, true),
  ('verified_partner', 'chat_attachments', 3650, null, true),
  ('verified', 'analytics_events', 3650, null, true),
  ('verified_partner', 'analytics_events', 3650, null, true),
  ('verified', 'temporary_files', 90, null, true),
  ('verified_partner', 'temporary_files', 90, null, true),
  ('free', 'temporary_files', 7, 512, true),
  ('pro', 'temporary_files', 30, 5120, true),
  ('enterprise', 'temporary_files', 90, null, true)
on conflict (plan_type, data_type) do update
set
  retention_days = excluded.retention_days,
  max_storage_mb = coalesce(public.retention_policies.max_storage_mb, excluded.max_storage_mb),
  is_active = excluded.is_active,
  updated_at = now()
where public.retention_policies.retention_days is distinct from excluded.retention_days
   or public.retention_policies.is_active is distinct from excluded.is_active;

-- ===========================================================================
-- PART B. Extend public.run_scheduled_cleanup() with temporary_files audit
-- ===========================================================================

create or replace function public.run_scheduled_cleanup()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
DECLARE
    _policy RECORD;
    _cutoff TIMESTAMPTZ;
    _deleted_count INTEGER;
    _held_count INTEGER;
    _total_deleted INTEGER := 0;
BEGIN
    RAISE NOTICE '[CLEANUP] Starting scheduled cleanup at %', now();

    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'analytics_events' AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.analytics_events ae
            WHERE ae.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = ae.nonprofit_id AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING ae.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('analytics_events', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'chat_attachments' AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_interactions pi
            WHERE pi.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pi.nonprofit_id AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING pi.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_interactions', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    _cutoff := now() - INTERVAL '365 days';
    WITH deleted AS (
        DELETE FROM public.contact_submissions WHERE created_at < _cutoff AND status = 'resolved' RETURNING id
    )
    SELECT count(*) INTO _deleted_count FROM deleted;
    IF _deleted_count > 0 THEN
        _total_deleted := _total_deleted + _deleted_count;
        INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
        VALUES ('contact_submissions', _deleted_count, jsonb_build_object('cutoff_date', _cutoff, 'status_filter', 'resolved'));
    END IF;

    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'phil_turns' AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_turns pt
            WHERE pt.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pt.nonprofit_id AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING pt.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_turns', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'phil_conversations' AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_conversations pc
            WHERE pc.updated_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pc.nonprofit_id AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_memory_entries me
                  WHERE me.conversation_id = pc.id AND me.status NOT IN ('forgotten', 'superseded')
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_tasks pt
                  WHERE pt.conversation_id = pc.id AND pt.status NOT IN ('executed', 'completed', 'rejected', 'cancelled')
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_work_items pw
                  WHERE pw.conversation_id = pc.id AND pw.status NOT IN ('executed', 'rejected', 'cancelled')
              )
            RETURNING pc.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_conversations', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days
            ));
        END IF;

        SELECT count(*) INTO _held_count
        FROM public.phil_conversations pc
        WHERE pc.updated_at < _cutoff
          AND EXISTS (
              SELECT 1 FROM public.nonprofits n
              WHERE n.id = pc.nonprofit_id AND COALESCE(n.plan_type, 'free') = _policy.plan_type
          );
        IF _held_count > 0 THEN
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_conversations_held', _held_count, jsonb_build_object(
                'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days,
                'reason', 'still backs non-terminal memory, task, or work item'
            ));
        END IF;
    END LOOP;

    -- Measure overdue temporary storage objects against retention_policies
    IF pg_catalog.to_regclass('storage.objects') IS NOT NULL THEN
        FOR _policy IN
            SELECT rp.plan_type, rp.retention_days
            FROM public.retention_policies rp
            WHERE rp.data_type = 'temporary_files' AND rp.is_active = true
        LOOP
            _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
            SELECT count(*) INTO _held_count
            FROM storage.objects so
            WHERE so.bucket_id IN ('phil-attachments', 'onboarding-files', 'temp-uploads')
              AND so.created_at < _cutoff
              AND (
                  (_policy.plan_type = 'free' AND (
                      strpos(so.name, '/') <= 1
                      OR split_part(so.name, '/', 1) IN ('temp', 'staging')
                      OR NOT EXISTS (SELECT 1 FROM public.nonprofits n WHERE n.id = split_part(so.name, '/', 1))
                  ))
                  OR EXISTS (
                      SELECT 1 FROM public.nonprofits n
                      WHERE n.id = split_part(so.name, '/', 1) AND COALESCE(n.plan_type, 'free') = _policy.plan_type
                  )
              );
            IF _held_count > 0 THEN
                INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
                VALUES ('temporary_files_overdue', _held_count, jsonb_build_object(
                    'plan_type', _policy.plan_type, 'cutoff_date', _cutoff, 'retention_days', _policy.retention_days,
                    'reason', 'awaiting storage-cleanup Edge Storage API sweep'
                ));
            END IF;
        END LOOP;
    END IF;

    IF _total_deleted > 0 THEN
        RAISE NOTICE '[CLEANUP] Completed. Total records cleaned: %', _total_deleted;
    ELSE
        RAISE NOTICE '[CLEANUP] Completed. No records to clean.';
    END IF;
END;
$function$;

-- ===========================================================================
-- PART C. Immediate seat-deactivation channel thread cutoff
-- ===========================================================================

create schema if not exists _internal;

create or replace function _internal.close_text_threads_on_seat_deactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.profile_id is not null
     and old.nonprofit_id is not null
     and (
       tg_op = 'DELETE'
       or (coalesce(old.status, '') = 'active' and coalesce(new.status, '') <> 'active')
     )
  then
    update public.phil_conversations
    set
      status = 'archived',
      archived_at = coalesce(archived_at, now()),
      updated_at = now()
    where user_id = old.profile_id
      and nonprofit_id = old.nonprofit_id
      and (archived_at is null or coalesce(status, 'active') = 'active');
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function _internal.close_text_threads_on_seat_deactivation()
  from public, anon, authenticated;

comment on function _internal.close_text_threads_on_seat_deactivation() is
  'Archives open public.phil_conversations threads for (user_id = old.profile_id, nonprofit_id = old.nonprofit_id) whenever a public.nonprofit_team seat leaves active status or is deleted.';

drop trigger if exists nonprofit_team_close_text_threads_on_deactivation on public.nonprofit_team;

create trigger nonprofit_team_close_text_threads_on_deactivation
  after update of status or delete on public.nonprofit_team
  for each row
  execute function _internal.close_text_threads_on_seat_deactivation();
