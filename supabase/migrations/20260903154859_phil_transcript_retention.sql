-- 20260903154859_phil_transcript_retention.sql
--
-- WHY THIS EXISTS. The public copy promises that assistant chat logs expire on a
-- recurring job. Until this file, nothing deleted them. Verified live 2026-09-03:
-- public.run_scheduled_cleanup() swept analytics_events, phil_interactions (under
-- the data type 'chat_attachments') and resolved contact_submissions, and nothing
-- else. public.phil_conversations (83 rows, oldest created_at 2026-03-16) and
-- public.phil_turns (1171 rows, oldest 2026-07-26) had no deletion or TTL path at
-- all, and phil_turns holds the question and the answer verbatim.
--
-- WHAT THIS FILE DOES, in four parts:
--   1. Captures configuration that is already live but appears in no migration:
--      the 9 retention_policies rows and the weekly-data-cleanup cron schedule.
--      Both halves are written to be an EXACT no-op against production.
--   2. Declares retention windows for phil_conversations and phil_turns.
--   3. Extends run_scheduled_cleanup() with those two sweeps, preserving the
--      three existing sweeps byte for byte.
--   4. Nothing here is destructive to schema. It creates rows and replaces one
--      function body. It does, once applied, arm two DELETE paths that did not
--      exist before, so read the blast radius below before applying.
--
-- ── BLAST RADIUS OF THE FIRST PRODUCTION RUN: ZERO ROWS ─────────────────────
--
-- Measured live 2026-09-03, and the number is zero for a reason worth reading
-- rather than a coincidence worth ignoring.
--
--   select count(*) from public.phil_turns
--     where created_at < now() - interval '180 days';          ->  0
--   select count(*) from public.phil_conversations
--     where updated_at < now() - interval '180 days';          ->  0
--
-- Every conversation and every turn currently belongs to an organisation whose
-- plan_type is 'verified' or 'verified_partner':
--
--   turns by org plan:  verified 1169, verified_partner 2
--   conv  by org plan:  verified   61, verified_partner 22
--
-- src/config/tier-limits.manifest.json aliases 'verified_partner' and
-- 'enterprise' onto the canonical tier 'verified'. So every live transcript sits
-- on the 3650 day window the public copy calls "10 years enterprise", not on the
-- 180 day one. The first run deletes nothing, and will keep deleting nothing for
-- roughly a decade unless a free-tier organisation starts using the assistant.
-- The nearest future deletions, if a conversation were on the free window today,
-- would be 7 conversations inside 30 days and 17 inside 90. They are not, so
-- that number is a bound, not a forecast.
--
-- DO NOT read the zero as "this file does nothing". It arms the path. The path
-- being armed is what makes the public copy true; the path being cold is what
-- the copy must not overstate. Both are said out loud in
-- docs/DATA_RETENTION_AND_DISPOSAL_POLICY.md.
--
-- ── FOREIGN KEY SAFETY, INTROSPECTED LIVE BEFORE THE DELETE WAS WRITTEN ─────
--
-- Ten constraints reference public.phil_conversations. confdeltype, live:
--
--   phil_memory_entries       ... ON DELETE CASCADE   <-- the only cascade
--   phil_assistant_runs       ... ON DELETE SET NULL
--   phil_conversations        (branched_from_conversation_id) ON DELETE SET NULL
--   phil_feedback             ... ON DELETE SET NULL
--   phil_orchestration_runs   ... ON DELETE SET NULL
--   phil_phase_artifacts      ... ON DELETE SET NULL
--   phil_preferences          ... ON DELETE SET NULL
--   phil_tasks                ... ON DELETE SET NULL
--   phil_work_items           ... ON DELETE SET NULL
--   phil_workflow_requests    ... ON DELETE SET NULL
--
-- No RESTRICT and no NO ACTION, so the delete cannot fail outright on a child.
-- The one cascade is the dangerous one: phil_memory_entries is what the
-- assistant remembers, it carries its own lifecycle (statuses candidate, active,
-- approved, forgotten, superseded, plus three separate cron jobs), and 94 of its
-- 206 live rows carry a conversation_id. Deleting a conversation would destroy
-- approved memory that memory's own policy says to keep.
--
-- So the conversation sweep HOLDS BACK, rather than deletes, any conversation
-- that still backs non-terminal state:
--   - a phil_memory_entries row whose status is not 'forgotten' or 'superseded'
--     (4 conversations live today);
--   - a phil_tasks row not in a terminal status (8 tasks carry a conversation_id
--     live, all 'active');
--   - a phil_work_items row not in a terminal status (0 carry one live).
-- The task and work-item holds are not about cascade, which is SET NULL for
-- both; they are about not orphaning a task somebody is still waiting on from
-- the transcript that explains it.
--
-- A hold is a retention hole, so it is COUNTED AND LOGGED every run as
-- cleanup_type 'phil_conversations_held'. A hole nobody measures is how a claim
-- like the one this file is fixing survives for months. The hold is not
-- permanent: memory ages to 'forgotten' and is purged by phil_memory_sweep_expired
-- and phil_memory_forgotten_purge, at which point the conversation becomes
-- eligible on the next weekly run.
--
-- phil_turns has NO foreign key at all, in either direction. It does not
-- reference phil_conversations and nothing but phil_online_grades references it
-- (turn_id ON DELETE CASCADE, confirmed live, and correct: a grade is telemetry
-- about a turn and has no meaning without it). So turns and conversations sweep
-- INDEPENDENTLY. The transcript lives in two places, phil_conversations.messages
-- as jsonb and phil_turns.question / phil_turns.answer as text, and deleting one
-- does not touch the other.
--
-- ── AGE COLUMN, CHOSEN DELIBERATELY ────────────────────────────────────────
--
-- phil_conversations is swept on updated_at, not created_at. Both columns exist.
-- A long-running thread opened in March and used yesterday must not be deleted
-- for having been created six months ago. phil_turns has only created_at, and a
-- turn is immutable, so created_at is the right and only choice there.
--
-- ── PLAN VOCABULARY, AND A GAP THIS FILE DOES NOT CLOSE ────────────────────
--
-- The existing 9 policy rows use plan_type 'free', 'pro' and 'enterprise'. The
-- live nonprofits table holds only 'free' (626), 'verified' (3) and
-- 'verified_partner' (1). The existing sweeps match plan_type literally, so
-- 'verified' organisations are matched by NO existing policy row and are not
-- swept at all by the analytics_events or chat_attachments sweeps today. That is
-- a pre-existing gap in those three sweeps. This file does NOT change it,
-- because part 1 has to stay an exact no-op, and widening an existing sweep is a
-- behaviour change that belongs in its own cell.
--
-- The two NEW data types are seeded against the vocabulary the database actually
-- holds, so they are not decoration: 'verified' and 'verified_partner' get the
-- same 3650 days that 'enterprise' gets, which is what the tier manifest already
-- says those aliases mean.
--
-- Still open, and named rather than invented: the canonical tier 'plus' has no
-- row here, because the public copy states windows for free, pro and enterprise
-- only and this file will not make up a number the copy does not promise. There
-- are 0 'plus' organisations live. A 'plus' organisation's transcripts would not
-- be swept. The sweep fails SAFE in that direction, keeping data rather than
-- deleting it on a guessed policy.
--
-- ── APPLYING IT ────────────────────────────────────────────────────────────
--
-- Additive. Migrations are applied by a human at land time, not by this cell.
-- Until a person applies this to production, production still has the old
-- three-sweep function and nothing deletes a transcript.

-- ═══════════════════════════════════════════════════════════════════════════
-- PART 1a. Capture the 9 live retention_policies rows.
-- ═══════════════════════════════════════════════════════════════════════════
-- Values read from production 2026-09-03. ON CONFLICT DO NOTHING against the
-- live UNIQUE (plan_type, data_type) makes this an exact no-op there, and makes
-- a fresh database match production instead of starting empty.

insert into public.retention_policies (plan_type, data_type, retention_days, max_storage_mb, is_active)
values
  ('free', 'analytics_events', 90, null, true),
  ('pro', 'analytics_events', 365, null, true),
  ('enterprise', 'analytics_events', 3650, null, true),
  ('free', 'chat_attachments', 180, 1024, true),
  ('pro', 'chat_attachments', 730, 51200, true),
  ('enterprise', 'chat_attachments', 3650, null, true),
  ('free', 'temp_files', 7, 512, true),
  ('pro', 'temp_files', 30, 5120, true),
  ('enterprise', 'temp_files', 90, null, true)
on conflict (plan_type, data_type) do nothing;

-- ═══════════════════════════════════════════════════════════════════════════
-- PART 1b. Capture the live weekly-data-cleanup cron schedule.
-- ═══════════════════════════════════════════════════════════════════════════
-- Live 2026-09-03: jobid 1, schedule '0 3 * * 0', command
-- 'SELECT public.run_scheduled_cleanup()', active. It appears in no migration in
-- this repo, so the schedule production runs on has never been captured.
--
-- Deliberately NOT the unschedule-then-schedule pattern used by
-- 20260518030000_verification_cron_schedules.sql. That pattern is idempotent but
-- it is not a no-op: it destroys and recreates the job, which changes its jobid
-- and drops its run history. Here the job already exists and is correct, so the
-- guard is existence-based and production is left untouched.
--
-- pg_cron is a managed extension present on hosted Supabase and absent from the
-- local CI stack, so a missing extension raises a notice rather than failing,
-- exactly as the verification cron migration does. pg_net is not checked because
-- this job makes no HTTP call.

do $phil_transcript_retention_cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; skipping weekly-data-cleanup schedule capture.';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'weekly-data-cleanup') then
    raise notice 'weekly-data-cleanup already scheduled; leaving it exactly as it is.';
    return;
  end if;

  perform cron.schedule(
    'weekly-data-cleanup',
    '0 3 * * 0',
    $cron$SELECT public.run_scheduled_cleanup()$cron$
  );
  raise notice 'weekly-data-cleanup scheduled.';
end;
$phil_transcript_retention_cron$;

-- ═══════════════════════════════════════════════════════════════════════════
-- PART 2. Retention windows for the conversation tables.
-- ═══════════════════════════════════════════════════════════════════════════
-- 180 free / 730 pro / 3650 enterprise are the windows the public copy already
-- promises for assistant chat logs. 'verified' and 'verified_partner' carry the
-- enterprise window because src/config/tier-limits.manifest.json aliases
-- 'enterprise' onto 'verified', and because they are the only plan values that
-- hold a live transcript. See the plan-vocabulary note in the header for why
-- 'plus' is absent.

insert into public.retention_policies (plan_type, data_type, retention_days, max_storage_mb, is_active)
values
  ('free', 'phil_conversations', 180, null, true),
  ('pro', 'phil_conversations', 730, null, true),
  ('enterprise', 'phil_conversations', 3650, null, true),
  ('verified', 'phil_conversations', 3650, null, true),
  ('verified_partner', 'phil_conversations', 3650, null, true),
  ('free', 'phil_turns', 180, null, true),
  ('pro', 'phil_turns', 730, null, true),
  ('enterprise', 'phil_turns', 3650, null, true),
  ('verified', 'phil_turns', 3650, null, true),
  ('verified_partner', 'phil_turns', 3650, null, true)
on conflict (plan_type, data_type) do nothing;

-- ═══════════════════════════════════════════════════════════════════════════
-- PART 3. run_scheduled_cleanup(), with the two transcript sweeps added.
-- ═══════════════════════════════════════════════════════════════════════════
-- The first three sweeps below are the live body as introspected by
-- pg_get_functiondef on 2026-09-03, reproduced without alteration. Only the two
-- new sweeps and the _held_count declaration are added. SECURITY DEFINER and
-- SET search_path TO '' are preserved, so every reference stays schema-qualified.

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

    -- Clean up old analytics events
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'analytics_events'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.analytics_events ae
            WHERE ae.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = ae.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING ae.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('analytics_events', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    -- Clean up expired phil_interactions
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'chat_attachments'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_interactions pi
            WHERE pi.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pi.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING pi.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_interactions', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    -- Clean up resolved contact submissions older than 1 year
    _cutoff := now() - INTERVAL '365 days';
    WITH deleted AS (
        DELETE FROM public.contact_submissions
        WHERE created_at < _cutoff
          AND status = 'resolved'
        RETURNING id
    )
    SELECT count(*) INTO _deleted_count FROM deleted;
    IF _deleted_count > 0 THEN
        _total_deleted := _total_deleted + _deleted_count;
        INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
        VALUES ('contact_submissions', _deleted_count, jsonb_build_object(
            'cutoff_date', _cutoff,
            'status_filter', 'resolved'
        ));
    END IF;

    -- ─────────────────────────────────────────────────────────────────────
    -- Clean up expired phil_turns. Added 2026-09-03.
    -- A turn holds the question and the answer verbatim and had no TTL path.
    -- Swept on created_at because that is the only timestamp it has, and a turn
    -- is immutable once written. phil_online_grades.turn_id cascades, which is
    -- intended: a grade is telemetry about a turn.
    -- ─────────────────────────────────────────────────────────────────────
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'phil_turns'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_turns pt
            WHERE pt.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pt.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING pt.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_turns', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    -- ─────────────────────────────────────────────────────────────────────
    -- Clean up expired phil_conversations. Added 2026-09-03.
    -- Swept on updated_at so a thread still in use is not deleted for having
    -- been created long ago. Held back while the conversation still backs
    -- non-terminal memory, a live task, or a live work item: see the foreign
    -- key note in this migration's header for why, in particular that
    -- phil_memory_entries is the one child that CASCADES.
    -- The count that was held is logged every run, because an unmeasured
    -- retention hole is exactly the failure this migration exists to fix.
    -- ─────────────────────────────────────────────────────────────────────
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'phil_conversations'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_conversations pc
            WHERE pc.updated_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pc.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_memory_entries me
                  WHERE me.conversation_id = pc.id
                    AND me.status NOT IN ('forgotten', 'superseded')
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_tasks pt
                  WHERE pt.conversation_id = pc.id
                    AND pt.status NOT IN ('executed', 'completed', 'rejected', 'cancelled')
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.phil_work_items pw
                  WHERE pw.conversation_id = pc.id
                    AND pw.status NOT IN ('executed', 'rejected', 'cancelled')
              )
            RETURNING pc.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_conversations', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;

        -- Whatever is still past the cutoff after the delete above is exactly
        -- the set that was held back, so this needs no second predicate.
        SELECT count(*) INTO _held_count
        FROM public.phil_conversations pc
        WHERE pc.updated_at < _cutoff
          AND EXISTS (
              SELECT 1 FROM public.nonprofits n
              WHERE n.id = pc.nonprofit_id
                AND COALESCE(n.plan_type, 'free') = _policy.plan_type
          );
        IF _held_count > 0 THEN
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_conversations_held', _held_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days,
                'reason', 'still backs non-terminal memory, task, or work item'
            ));
        END IF;
    END LOOP;

    IF _total_deleted > 0 THEN
        RAISE NOTICE '[CLEANUP] Completed. Total records cleaned: %', _total_deleted;
    ELSE
        RAISE NOTICE '[CLEANUP] Completed. No records to clean.';
    END IF;
END;
$function$;

comment on function public.run_scheduled_cleanup() is
  'Weekly retention sweep, run by the weekly-data-cleanup cron job. Sweeps analytics_events, phil_interactions, resolved contact_submissions, phil_turns and phil_conversations against public.retention_policies. Conversations are swept on updated_at and held back while they still back non-terminal memory, tasks, or work items; the held count is written to cleanup_audit_log as phil_conversations_held. A plan_type with no active policy row is never swept, which fails safe toward keeping data.';
