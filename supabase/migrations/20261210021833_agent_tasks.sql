-- 20261210021833_agent_tasks.sql
--
-- Allocated by: npm run migrations:new -- agent_tasks (disk allocation; version
-- 20261210021833 checked absent from the live ledger, whose max was 20261209185812, in
-- .claude/plans/agent-task-engine/schema-attestation.md).
--
-- WHY. Background agent tasks, cell C2 (plan approved by Dishant 2026-12-09). Phil
-- proposes a long job in chat (build a workspace, write a report), the person presses
-- Start, the job keeps running after the chat closes, and when it ends the person is
-- alerted through the existing alert path (phil_notifications plus text or email per
-- their settings) and can open the finished task. This table is the task record: what
-- was asked, the closed action list, progress, the result and the stop request. The
-- runner is the `agent_task` job kind in phil-job-worker; its durable steps live in
-- task_run_steps under run_key `agent:<id>`, so no step table is added here.
--
-- WHAT THIS ADDS (additive only, nothing existing is altered):
--   public.phil_agent_tasks                          one row per started task
--   _internal.phil_agent_tasks_stop_guard()          trigger: the stop request is
--                                                    stamped by the server and sticky
--
-- WHO MAY REACH WHAT (behaviour in supabase/tests/agentTasks.test.sql):
--   anon           nothing. Every privilege revoked; no policy names anon.
--   authenticated  SELECT own rows (user_id = auth.uid()) of an org where they still
--                  hold a seat (active team row, active admin row, or owner; the same
--                  inlined predicate as 20261012121554_phil_notifications). UPDATE of
--                  stop_requested_at only (column grant), same predicate. No INSERT,
--                  no DELETE, no other column.
--   service_role   SELECT, INSERT, UPDATE, DELETE (bypasses RLS). The only writer of
--                  everything except the stop request. The Start button's Edge
--                  function (cell C3) inserts; the worker updates progress and result.
--
-- STOP REQUEST. The browser may set stop_requested_at, never clear or move it: the
-- BEFORE UPDATE trigger stamps now() on the first set (whatever value the client sent)
-- and keeps the first stamp afterwards. The worker reads it between steps and ends the
-- task `stopped`.
--
-- AI-DERIVED CHANGES are never written here or by the runner: they are staged as
-- phil_work_items with approval_route.origin `agent:<id>`, so a person reviews and
-- confirms each one. needs_review_count is that count, for display only.
--
-- BORN-OPEN DEFAULTS. On prod pg_default_acl grants every new public table to
-- authenticated and service_role (and to anon for tables supabase_admin creates).
-- This file revokes everything and grants back exactly what is listed above, and the
-- final DO block fails the migration if any of that did not hold.
--
-- ROLLBACK (only before any reader ships; it drops data):
--   drop table if exists public.phil_agent_tasks;
--   drop function if exists _internal.phil_agent_tasks_stop_guard();
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.

-- ---------------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------------

create table if not exists public.phil_agent_tasks (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid,
  title text not null
    constraint phil_agent_tasks_title_length
    check (char_length(btrim(title)) between 1 and 140),
  kind text not null
    constraint phil_agent_tasks_kind_shape
    check (kind ~ '^[a-z][a-z0-9_]{0,39}$'),
  instructions text not null
    constraint phil_agent_tasks_instructions_length
    check (char_length(btrim(instructions)) between 1 and 8000),
  allowed_actions text[] not null default '{}'::text[]
    constraint phil_agent_tasks_allowed_actions_size
    check (coalesce(array_length(allowed_actions, 1), 0) <= 40),
  status text not null default 'queued'
    constraint phil_agent_tasks_status_check
    check (status in ('queued', 'running', 'done', 'failed', 'stopped')),
  steps_total smallint not null default 0
    constraint phil_agent_tasks_steps_total_range
    check (steps_total between 0 and 50),
  steps_done smallint not null default 0
    constraint phil_agent_tasks_steps_done_range
    check (steps_done between 0 and 50),
  eta_seconds integer
    constraint phil_agent_tasks_eta_range
    check (eta_seconds is null or eta_seconds between 0 and 86400),
  notify jsonb not null default '{"channels": ["inbox"]}'::jsonb
    constraint phil_agent_tasks_notify_object
    check (jsonb_typeof(notify) = 'object'),
  result_summary text
    constraint phil_agent_tasks_result_summary_length
    check (result_summary is null or char_length(result_summary) <= 4000),
  result jsonb
    constraint phil_agent_tasks_result_shape
    check (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 262144)),
  needs_review_count smallint not null default 0
    constraint phil_agent_tasks_needs_review_range
    check (needs_review_count between 0 and 1000),
  job_id uuid references public.phil_jobs(id) on delete set null,
  stop_requested_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_agent_tasks_finished_when_ended
    check (status not in ('done', 'failed', 'stopped') or finished_at is not null)
);

comment on table public.phil_agent_tasks is
  'Background agent tasks Phil runs after a person pressed Start. One row per task. '
  'Written by the service role (Start function and phil-job-worker agent_task jobs); '
  'the owner reads their own rows while they hold a seat and may set stop_requested_at, '
  'nothing else. Steps live in task_run_steps under run_key agent:<id>; AI-derived '
  'changes are staged as phil_work_items with origin agent:<id>. 2026-12-09.';
comment on column public.phil_agent_tasks.kind is
  'What kind of job, in lower snake case (for example build_workspace, write_report). '
  'Shape-checked, not a closed list, so a new kind needs no constraint change.';
comment on column public.phil_agent_tasks.allowed_actions is
  'The closed action list the person approved at Start. The runner offers and accepts '
  'nothing outside it.';
comment on column public.phil_agent_tasks.notify is
  'The alert channels the person chose for this task: {"channels": ["inbox", "sms", '
  '"email", "imessage"]}. Only channels on in phil_notify_prefs are ever sent.';
comment on column public.phil_agent_tasks.result is
  'Server-written result: {"steps": [...], "workItemIds": [...], "citations": [...]}.';
comment on column public.phil_agent_tasks.stop_requested_at is
  'Set by the owner to ask the task to stop. Stamped now() by trigger on first set and '
  'never cleared; the worker ends the task stopped before its next step.';

create index if not exists phil_agent_tasks_owner_recent
  on public.phil_agent_tasks (user_id, nonprofit_id, created_at desc)
  where deleted_at is null;

create index if not exists phil_agent_tasks_live
  on public.phil_agent_tasks (nonprofit_id, status)
  where deleted_at is null and status in ('queued', 'running');

create index if not exists phil_agent_tasks_job
  on public.phil_agent_tasks (job_id)
  where job_id is not null;

alter table public.phil_agent_tasks enable row level security;

-- ---------------------------------------------------------------------------
-- 2. The stop guard
-- ---------------------------------------------------------------------------

create or replace function _internal.phil_agent_tasks_stop_guard()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if old.stop_requested_at is not null then
    new.stop_requested_at := old.stop_requested_at;
  elsif new.stop_requested_at is not null then
    new.stop_requested_at := pg_catalog.now();
  end if;
  return new;
end;
$function$;

comment on function _internal.phil_agent_tasks_stop_guard() is
  'BEFORE UPDATE trigger on phil_agent_tasks: the stop request is stamped by the server '
  'on first set and can never be cleared or moved. 2026-12-09.';

revoke all on function _internal.phil_agent_tasks_stop_guard() from public;
revoke all on function _internal.phil_agent_tasks_stop_guard() from anon;
revoke all on function _internal.phil_agent_tasks_stop_guard() from authenticated;

drop trigger if exists phil_agent_tasks_stop_guard on public.phil_agent_tasks;
create trigger phil_agent_tasks_stop_guard
  before update on public.phil_agent_tasks
  for each row execute function _internal.phil_agent_tasks_stop_guard();

drop trigger if exists phil_agent_tasks_updated_at on public.phil_agent_tasks;
create trigger phil_agent_tasks_updated_at
  before update on public.phil_agent_tasks
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 3. Grants
-- ---------------------------------------------------------------------------

revoke all on table public.phil_agent_tasks from public;
revoke all on table public.phil_agent_tasks from anon;
revoke all on table public.phil_agent_tasks from authenticated;
revoke all on table public.phil_agent_tasks from service_role;
grant select on table public.phil_agent_tasks to authenticated;
grant update (stop_requested_at) on table public.phil_agent_tasks to authenticated;
grant select, insert, update, delete on table public.phil_agent_tasks to service_role;

-- ---------------------------------------------------------------------------
-- 4. Policies
-- ---------------------------------------------------------------------------

drop policy if exists phil_agent_tasks_select_own on public.phil_agent_tasks;
create policy phil_agent_tasks_select_own on public.phil_agent_tasks
  as permissive for select to authenticated
  using (
    user_id = (select auth.uid())
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_agent_tasks.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_agent_tasks.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_agent_tasks.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_agent_tasks_update_stop_own on public.phil_agent_tasks;
create policy phil_agent_tasks_update_stop_own on public.phil_agent_tasks
  as permissive for update to authenticated
  using (
    user_id = (select auth.uid())
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_agent_tasks.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_agent_tasks.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_agent_tasks.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    user_id = (select auth.uid())
    and deleted_at is null
  );

comment on policy phil_agent_tasks_select_own on public.phil_agent_tasks is
  'Owner reads their own live tasks while they hold a seat in the org (active team '
  'row, active admin row, or owner). 2026-12-09.';
comment on policy phil_agent_tasks_update_stop_own on public.phil_agent_tasks is
  'Owner asks their own task to stop. The column grant limits the browser to '
  'stop_requested_at; the trigger stamps it. 2026-12-09.';

-- ---------------------------------------------------------------------------
-- 5. Fail closed: abort unless RLS, grants and policies are exactly as stated.
-- ---------------------------------------------------------------------------

do $$
declare
  v_tbl constant text := 'public.phil_agent_tasks';
  v_priv text;
  v_col text;
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = v_tbl::regclass) then
    raise exception '%: row level security is off', v_tbl;
  end if;
  foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('anon', v_tbl, v_priv) then
      raise exception '%: anon holds %', v_tbl, v_priv;
    end if;
  end loop;
  if has_any_column_privilege('anon', v_tbl, 'SELECT')
     or has_any_column_privilege('anon', v_tbl, 'INSERT')
     or has_any_column_privilege('anon', v_tbl, 'UPDATE') then
    raise exception '%: anon holds a column privilege', v_tbl;
  end if;
  if not has_table_privilege('authenticated', v_tbl, 'SELECT') then
    raise exception '%: authenticated lost SELECT', v_tbl;
  end if;
  foreach v_priv in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('authenticated', v_tbl, v_priv) then
      raise exception '%: authenticated holds table-level %', v_tbl, v_priv;
    end if;
  end loop;
  foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
    if not has_table_privilege('service_role', v_tbl, v_priv) then
      raise exception '%: service_role lacks %', v_tbl, v_priv;
    end if;
  end loop;
  if exists (
    select 1 from pg_policy p
     where p.polrelid = v_tbl::regclass
       and (p.polroles = '{0}'::oid[]
            or 'anon'::regrole::oid = any (p.polroles)
            or p.polcmd in ('a', 'd', '*'))
  ) then
    raise exception '%: a policy reaches PUBLIC or anon, or grants INSERT, DELETE or ALL', v_tbl;
  end if;

  -- The browser may change stop_requested_at and nothing else, and inserts nothing.
  if not has_column_privilege('authenticated', v_tbl, 'stop_requested_at', 'UPDATE') then
    raise exception '%: authenticated cannot update stop_requested_at', v_tbl;
  end if;
  foreach v_col in array array['id', 'nonprofit_id', 'user_id', 'thread_id', 'title', 'kind',
                               'instructions', 'allowed_actions', 'status', 'steps_total',
                               'steps_done', 'eta_seconds', 'notify', 'result_summary', 'result',
                               'needs_review_count', 'job_id', 'started_at', 'finished_at',
                               'created_at', 'updated_at', 'deleted_at'] loop
    if has_column_privilege('authenticated', v_tbl, v_col, 'UPDATE') then
      raise exception '%: authenticated may update %', v_tbl, v_col;
    end if;
    if has_column_privilege('authenticated', v_tbl, v_col, 'INSERT') then
      raise exception '%: authenticated may insert %', v_tbl, v_col;
    end if;
  end loop;

  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = '_internal.phil_agent_tasks_stop_guard()'::regprocedure
       and (a.grantee = 0 or a.grantee = 'anon'::regrole::oid)
  ) then
    raise exception 'phil_agent_tasks: the stop guard is executable by PUBLIC or anon';
  end if;
end $$;
