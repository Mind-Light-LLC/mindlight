-- 20261020215503_task_runs_awaiting_approval.sql
--
-- Task runs can wait on a person (Phil v1 D3; tracker RV2 and AO4). 2026-10-20.
--
-- A widget task run that staged work for approval now ends 'awaiting_approval'
-- instead of 'delivered'. When the person approves or declines in the app, the
-- resume job (supabase/functions/_shared/taskRuns/runResume.ts) moves the row to
-- 'delivered' or 'cancelled' from the run's saved steps.
--
-- ADDITIVE. Every status the check allowed before is still allowed; the only
-- change is one more value. task_runs_counted_only_delivered is untouched, so a
-- waiting run is never counted. Service role is still the only writer.

alter table public.task_runs drop constraint if exists task_runs_status_check;

alter table public.task_runs add constraint task_runs_status_check
  check (status in (
    'queued', 'running', 'delivered', 'failed', 'blocked', 'cancelled', 'awaiting_approval'
  ));

comment on column public.task_runs.status is
  'queued, running, delivered, failed, blocked, cancelled, or awaiting_approval (staged work '
  'waits on a person; the resume job settles it to delivered or cancelled). 2026-10-20.';
