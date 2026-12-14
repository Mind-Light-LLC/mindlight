-- 20261019181645_task_run_steps.sql
--
-- Allocated by: npm run migrations:new -- task_run_steps (disk scan; the live
-- ledger was not consulted because this shell has no SUPABASE_DB_URL).
--
-- WHY. Phil v1 program workstream B (B1, D3), tracker AO4 and AO5. A widget task
-- run is one phil_jobs row that may be retried after a crash or a lost lease, and
-- may park waiting for a person's approval and be resumed by a later job. Before
-- this table the only record of progress was a checkpoint returned after the
-- whole run, and resume worked by telling the model not to repeat itself. Nothing
-- stopped a retried attempt from calling the model again, proposing different
-- actions and staging a second approval, or inserting a second task_runs row.
--
-- WHAT THIS ADDS (additive only; nothing existing is altered or dropped):
--   public.task_run_steps  one row per step of a run: the model turn, each
--                          governed write, the run record. A step's result is
--                          saved before the next step starts. A retry or a
--                          resume reads the saved rows and REPLAYS a finished
--                          step from its result instead of running it again.
--
-- THE KEYS.
--   run_key          the run's identity across every job that works on it: the
--                    first job's id, carried forward in the resume payload.
--   step_index       0, 1, 2, ... in the order the run takes its steps.
--   idempotency_key  run_key:step_index:tool:sha256(args). Unique per org. The
--                    same key goes to the governed write path, so a second
--                    attempt at a write that landed before its row was marked
--                    succeeded is a no-op that returns the first receipt.
--   (nonprofit_id, run_key, step_index) is unique too, so an attempt that reaches
--   a saved index with different arguments is refused instead of forking the run.
--
-- SHAPE FOR LATER. Each row is what a Temporal activity would be (AO12): a named
-- call with deterministic input and a recorded result.
--
-- WHO MAY REACH WHAT:
--   anon           nothing.
--   authenticated  nothing. Results can carry record excerpts the model read;
--                  members see a run through task_runs and phil_work_items.
--   service_role   SELECT, INSERT, UPDATE (bypasses RLS). It is the only writer:
--                  the phil-job-worker task_run handler. DELETE is withheld; a
--                  step is retired with deleted_at, and a deleted org cascades.
-- RLS is on with no policy, so no API role other than service_role reads a row.
--
-- BORN-OPEN DEFAULTS. On prod pg_default_acl grants every new public table to anon
-- and authenticated. This file revokes everything, grants back exactly the above,
-- and the final DO block fails the migration if any of it did not hold.
--
-- DEPLOY. Do not apply from a cell. Applied at the production land on Dishant's
-- word, verified by object, then npm run types:supabase. The runtime reads this
-- table fail-soft: when it is missing, the task_run handler runs with an
-- in-memory step cursor, which is today's behaviour.
-- Attestation: .claude/plans/2026-10-19-task-run-steps/schema-attestation.md.
--
-- ROLLBACK (drops step history only; nothing else reads it):
--   drop table if exists public.task_run_steps;

create table if not exists public.task_run_steps (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  run_key text not null
    constraint task_run_steps_run_key_length check (char_length(run_key) between 1 and 200),
  step_index integer not null
    constraint task_run_steps_step_index_nonnegative check (step_index >= 0),
  tool text not null
    constraint task_run_steps_tool_shape check (tool ~ '^[a-z][a-z0-9_.:-]{0,79}$'),
  args_hash text not null
    constraint task_run_steps_args_hash_shape check (args_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key text not null
    constraint task_run_steps_idempotency_key_length
    check (char_length(idempotency_key) between 1 and 400),
  status text not null default 'started'
    constraint task_run_steps_status_check
    check (status in ('started', 'succeeded', 'cancelled')),
  result jsonb,
  job_id uuid references public.phil_jobs(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint task_run_steps_result_when_succeeded
    check (status <> 'succeeded' or (result is not null and completed_at is not null)),
  constraint task_run_steps_result_size
    check (result is null or octet_length(result::text) <= 262144),
  constraint task_run_steps_org_key_unique unique (nonprofit_id, idempotency_key),
  constraint task_run_steps_run_index_unique unique (nonprofit_id, run_key, step_index)
);

comment on table public.task_run_steps is
  'Durable steps of a widget task run (Phil v1 B1, D3). One row per model turn, '
  'governed write or run record, saved before the next step starts. A retry or '
  'resume replays a succeeded step from result and never re-executes it. Written '
  'only by the service role. 2026-10-19.';

create index if not exists task_run_steps_org_created
  on public.task_run_steps (nonprofit_id, created_at desc);
create index if not exists task_run_steps_job
  on public.task_run_steps (job_id)
  where job_id is not null;

drop trigger if exists task_run_steps_touch_updated_at on public.task_run_steps;
create trigger task_run_steps_touch_updated_at
  before update on public.task_run_steps
  for each row execute function public.update_updated_at_column();

alter table public.task_run_steps enable row level security;

revoke all on table public.task_run_steps from public, anon, authenticated, service_role;
grant select, insert, update on table public.task_run_steps to service_role;

-- Fail closed: abort unless RLS and grants are as stated.
do $$
declare
  v_priv text;
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.task_run_steps'::regclass) then
    raise exception 'task_run_steps: row level security is off';
  end if;
  foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('anon', 'public.task_run_steps', v_priv)
       or has_table_privilege('authenticated', 'public.task_run_steps', v_priv) then
      raise exception 'task_run_steps: anon or authenticated holds %', v_priv;
    end if;
  end loop;
  if has_any_column_privilege('anon', 'public.task_run_steps', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.task_run_steps', 'SELECT')
     or has_any_column_privilege('anon', 'public.task_run_steps', 'INSERT')
     or has_any_column_privilege('authenticated', 'public.task_run_steps', 'INSERT')
     or has_any_column_privilege('anon', 'public.task_run_steps', 'UPDATE')
     or has_any_column_privilege('authenticated', 'public.task_run_steps', 'UPDATE') then
    raise exception 'task_run_steps: anon or authenticated holds a column privilege';
  end if;
  foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE'] loop
    if not has_table_privilege('service_role', 'public.task_run_steps', v_priv) then
      raise exception 'task_run_steps: service_role lacks %', v_priv;
    end if;
  end loop;
  if has_table_privilege('service_role', 'public.task_run_steps', 'DELETE') then
    raise exception 'task_run_steps: service_role holds DELETE';
  end if;
  if exists (select 1 from pg_policy p where p.polrelid = 'public.task_run_steps'::regclass) then
    raise exception 'task_run_steps: carries a policy; it must carry none';
  end if;
end;
$$;
