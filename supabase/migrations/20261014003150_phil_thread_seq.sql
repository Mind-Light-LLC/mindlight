-- 20261014003150_phil_thread_seq.sql
--
-- Allocated by: npm run migrations:new -- phil_thread_seq (live ledger consulted,
-- 304 live versions; the stamp was allocated with --dry-run so the cell could claim
-- this exact path, then confirmed absent from every worktree and the live ledger).
--
-- WHY. Temporal always-on plan, Phase 2 step 1, approved by Dishant on 2026-10-13.
-- A durable ConversationWorkflow per Phil thread writes messages and agent steps to
-- Postgres. Clients subscribe to a "thread changed" ping and fetch the rows after
-- the last seq they hold, reloading the thread on any gap. Postgres stays the
-- record; the workflow is only the writer. This file is the data layer only. No
-- reader or writer ships with it.
--
-- WHAT A THREAD IS. public.phil_sessions, the v3 engine's thread (phil_turns.session_id
-- and phil_promises.thread_id point at it). phil_conversations is the browser sidebar
-- store and maps to no session. No per-message table exists on prod today.
--
-- WHAT THIS ADDS (additive only; nothing existing is altered or dropped):
--   public.phil_thread_messages  one row per message; seq per thread from 1, gapless,
--                                unique with thread_id; idempotency_key unique per thread.
--   public.phil_thread_steps     one row per agent step (turn_id, step, kind, status,
--                                idempotency key); row references only, no documents.
--   public.phil_thread_counters  the per-thread seq counter.
--   _internal trigger functions: message_assign_seq, step_assign_org, keys_immutable.
--
-- WHY A COUNTER TABLE AND NOT A COLUMN ON phil_sessions. The brief prefers
-- extending existing tables. phil_sessions grants authenticated UPDATE through
-- phil_sessions_update_norm (owner rows), and Postgres cannot withhold one column
-- of a table-level UPDATE grant, so a last_seq column there would be writable by
-- the thread owner from the browser: setting it back makes every later workflow
-- write fail on unique (thread_id, seq), setting it forward makes a permanent gap.
-- A separate service-role-only table keeps the counter out of every browser role.
--
-- HOW seq IS ALLOCATED, AND WHY IT IS GAPLESS. The BEFORE INSERT trigger
--   1. reads the thread's nonprofit_id from phil_sessions (and stamps it on the row,
--      so a caller cannot file a message under another org),
--   2. creates the counter row if missing (insert ... on conflict do nothing),
--   3. locks the counter row (select ... for update),
--   4. AFTER the lock, looks for an existing row with the same idempotency_key; if
--      one exists it reuses that row's seq and consumes nothing, so a plain insert
--      fails on the unique key and insert ... on conflict (thread_id,
--      idempotency_key) do nothing skips cleanly,
--   5. otherwise increments the counter and takes the new value.
-- The counter row lock is held until the writing transaction ends, so a second
-- writer on the same thread waits, and seq order equals commit order: a reader can
-- never see seq n+1 committed while n is still in flight. A rolled-back insert
-- rolls back its increment in the same transaction, so a failure leaves no gap.
-- Step 4 runs after step 3 on purpose: under READ COMMITTED each statement takes a
-- fresh snapshot, so a duplicate committed by the writer we waited on is visible.
-- Callers never choose seq or nonprofit_id; the trigger overwrites both.
--
-- BACKFILL. Existing conversation content lives in public.phil_turns (one row per
-- finished turn: question and answer). Each turn whose session_id resolves to a
-- phil_sessions row becomes two messages, the user question then the assistant
-- answer, numbered per thread in created_at order (ties broken by turn id). The 10
-- turns whose session_id resolves to no session are not copied. Keys are
-- phil_turns:<turn id>:user and phil_turns:<turn id>:assistant, so a later catch-up
-- copy of turns written between this migration and the workflow cutover can run
-- insert ... on conflict do nothing and through the trigger, which numbers them
-- after the backfilled rows. author_user_id is copied only when the user still
-- exists in auth.users. The counter is set to each thread's highest seq. The
-- backfill runs BEFORE the seq trigger is created, so it numbers rows itself.
--
-- MEMBERSHIP AND OWNERSHIP. A thread is personal (phil_sessions is owner-only), so the
-- browser reads a thread's rows only when (a) it owns the thread and (b) it holds an
-- ACTIVE seat in the thread's org, the strict inlined predicate of
-- 20261013181826_phil_promises (active team row, active admin row, or owner), not
-- _internal.is_member_of_tenant, which also admits status NULL and 'approved' seats.
--
-- WHO MAY REACH WHAT:
--   anon           nothing. Every privilege revoked on all three tables and all
--                  three functions; no policy names anon or PUBLIC.
--   authenticated  phil_thread_messages, phil_thread_steps: SELECT of live rows
--                  (deleted_at is null) under (a) and (b). No INSERT, UPDATE or
--                  DELETE, and no policy that would admit one.
--                  phil_thread_counters: nothing.
--   service_role   SELECT, INSERT, UPDATE on all three (bypasses RLS). It is the
--                  only writer: the workflow's activities. DELETE is withheld on
--                  messages and steps on purpose: removing a message leaves a hole
--                  in seq that every client reads as a gap. Retire a row with
--                  deleted_at. A deleted thread (phil_sessions row) still cascades.
--
-- SECURITY INVOKER everywhere. The triggers run as the writer, which is
-- service_role, and service_role already holds what they touch (phil_sessions
-- SELECT, the counter table). No function here is SECURITY DEFINER. Trigger
-- functions need no EXECUTE grant at fire time, so EXECUTE is revoked from every
-- API role including PUBLIC.
--
-- BORN-OPEN DEFAULTS. On prod pg_default_acl grants every new public table to anon
-- (rxtm) and authenticated (arwdDxtm), and Postgres grants every new function to
-- PUBLIC. This file revokes everything, grants back exactly the above, and the
-- final DO block fails the migration if any of it did not hold.
--
-- DEPLOY. Do not apply from a cell. It is applied at the production land on
-- Dishant's word, verified by object, then npm run types:supabase. Dry-run on prod
-- inside BEGIN ... ROLLBACK as authenticated and service_role: see
-- .claude/plans/2026-10-13-phil-thread-seq/schema-attestation.md.
--
-- ROLLBACK (only before any reader ships; it drops data):
--   drop table if exists public.phil_thread_steps;
--   drop table if exists public.phil_thread_messages;
--   drop table if exists public.phil_thread_counters;
--   drop function if exists _internal.phil_thread_message_assign_seq();
--   drop function if exists _internal.phil_thread_step_assign_org();
--   drop function if exists _internal.phil_thread_keys_immutable();

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.phil_thread_counters (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null
    constraint phil_thread_counters_thread_unique unique
    references public.phil_sessions(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  last_seq bigint not null default 0
    constraint phil_thread_counters_last_seq_nonnegative check (last_seq >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_thread_counters is
  'Per-thread message seq counter for the Phil ConversationWorkflow (Temporal plan '
  'phase 2). One row per phil_sessions thread. Written only by the seq trigger on '
  'phil_thread_messages, as the service role. No browser role reaches it. 2026-10-13.';

create table if not exists public.phil_thread_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.phil_sessions(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  seq bigint not null
    constraint phil_thread_messages_seq_positive check (seq > 0),
  turn_id uuid,
  role text not null
    constraint phil_thread_messages_role_check
    check (role in ('user', 'assistant', 'system')),
  channel text not null default 'web'
    constraint phil_thread_messages_channel_shape
    check (channel ~ '^[a-z][a-z0-9_]{0,31}$'),
  content text not null,
  author_user_id uuid references auth.users(id) on delete set null,
  idempotency_key text not null
    constraint phil_thread_messages_idempotency_key_length
    check (char_length(idempotency_key) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_thread_messages_thread_seq_unique unique (thread_id, seq),
  constraint phil_thread_messages_thread_idempotency_unique unique (thread_id, idempotency_key)
);

comment on table public.phil_thread_messages is
  'Phil thread messages (Temporal plan phase 2). One row per message in a '
  'phil_sessions thread. seq is per-thread, gapless, assigned by trigger in commit '
  'order; clients fetch rows after their last seq and reload on a gap. Written only '
  'by the service role; the thread owner reads while holding an active seat. '
  '2026-10-13.';
comment on column public.phil_thread_messages.seq is
  'Per-thread position, from 1, no gaps. Assigned by '
  '_internal.phil_thread_message_assign_seq; any caller value is overwritten.';
comment on column public.phil_thread_messages.idempotency_key is
  'Unique per thread. The workflow activity key, so a retry cannot write twice. '
  'Backfilled rows carry phil_turns:<turn id>:user|assistant.';
comment on column public.phil_thread_messages.turn_id is
  'The turn this message belongs to. Workflow-assigned; for backfilled rows the '
  'phil_turns id. No foreign key: turns are pruned on their own schedule.';

create index if not exists phil_thread_messages_org_created
  on public.phil_thread_messages (nonprofit_id, created_at desc);
create index if not exists phil_thread_messages_turn
  on public.phil_thread_messages (turn_id)
  where turn_id is not null;

create table if not exists public.phil_thread_steps (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.phil_sessions(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  turn_id uuid not null,
  step integer not null
    constraint phil_thread_steps_step_nonnegative check (step >= 0),
  kind text not null
    constraint phil_thread_steps_kind_check
    check (kind in ('model_call', 'tool_call', 'send')),
  status text not null default 'pending'
    constraint phil_thread_steps_status_check
    check (status in ('pending', 'running', 'succeeded', 'failed', 'cancelled')),
  idempotency_key text not null
    constraint phil_thread_steps_idempotency_key_length
    check (char_length(idempotency_key) between 1 and 200),
  attempt integer not null default 1
    constraint phil_thread_steps_attempt_positive check (attempt >= 1),
  message_id uuid references public.phil_thread_messages(id) on delete set null,
  llm_call_id uuid,
  job_id uuid references public.phil_jobs(id) on delete set null,
  tool_name text
    constraint phil_thread_steps_tool_name_shape
    check (tool_name is null or tool_name ~ '^[A-Za-z][A-Za-z0-9_.:-]{0,79}$'),
  error_code text
    constraint phil_thread_steps_error_code_length
    check (error_code is null or char_length(error_code) between 1 and 120),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_thread_steps_finished_when_terminal
    check (status not in ('succeeded', 'failed', 'cancelled') or finished_at is not null),
  constraint phil_thread_steps_thread_idempotency_unique unique (thread_id, idempotency_key),
  constraint phil_thread_steps_turn_step_unique unique (thread_id, turn_id, step)
);

comment on table public.phil_thread_steps is
  'Phil agent steps (Temporal plan phase 2). One row per model call, tool call or '
  'send inside a turn of a phil_sessions thread. Carries references to rows '
  '(message_id, llm_call_id, job_id, tool_name), never a stored document. Written '
  'only by the service role; the thread owner reads while holding an active seat. '
  '2026-10-13.';
comment on column public.phil_thread_steps.llm_call_id is
  'The phil_llm_calls row for a model_call step. No foreign key: that table is '
  'pruned on its own schedule.';
comment on column public.phil_thread_steps.message_id is
  'The phil_thread_messages row a send step produced. Must be in the same thread '
  '(enforced by _internal.phil_thread_step_assign_org).';

create index if not exists phil_thread_steps_org_created
  on public.phil_thread_steps (nonprofit_id, created_at desc);
create index if not exists phil_thread_steps_message
  on public.phil_thread_steps (message_id)
  where message_id is not null;
create index if not exists phil_thread_steps_job
  on public.phil_thread_steps (job_id)
  where job_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Backfill from phil_turns (before the seq trigger exists)
-- ---------------------------------------------------------------------------

insert into public.phil_thread_messages (
  thread_id, nonprofit_id, seq, turn_id, role, channel, content,
  author_user_id, idempotency_key, created_at, updated_at
)
select
  m.thread_id,
  m.nonprofit_id,
  row_number() over (
    partition by m.thread_id order by m.created_at, m.turn_id, m.part
  ) as seq,
  m.turn_id,
  m.role,
  m.channel,
  m.content,
  m.author_user_id,
  'phil_turns:' || m.turn_id::text || ':' || m.role,
  m.created_at,
  m.created_at
from (
  select
    s.id as thread_id,
    s.nonprofit_id,
    t.id as turn_id,
    t.created_at,
    case when t.channel ~ '^[a-z][a-z0-9_]{0,31}$' then t.channel else 'web' end as channel,
    v.part,
    v.role,
    v.content,
    case
      when v.role = 'user'
       and exists (select 1 from auth.users u where u.id = t.user_id)
      then t.user_id
    end as author_user_id
  from public.phil_turns t
  join public.phil_sessions s
    on s.id = case
      when t.session_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then t.session_id::uuid
    end
  cross join lateral (
    values (0, 'user', t.question), (1, 'assistant', t.answer)
  ) as v(part, role, content)
) as m
on conflict (thread_id, idempotency_key) do nothing;

insert into public.phil_thread_counters (thread_id, nonprofit_id, last_seq)
select m.thread_id, min(m.nonprofit_id), max(m.seq)
  from public.phil_thread_messages m
 group by m.thread_id
on conflict (thread_id) do update
  set last_seq = greatest(public.phil_thread_counters.last_seq, excluded.last_seq);

-- ---------------------------------------------------------------------------
-- 3. Trigger functions (SECURITY INVOKER, search_path '')
-- ---------------------------------------------------------------------------

create or replace function _internal.phil_thread_message_assign_seq()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_nonprofit_id text;
  v_last bigint;
  v_existing bigint;
begin
  select s.nonprofit_id into v_nonprofit_id
    from public.phil_sessions s
   where s.id = new.thread_id;
  if v_nonprofit_id is null then
    raise exception 'phil_thread_messages: thread % does not exist', new.thread_id
      using errcode = '23503';
  end if;
  new.nonprofit_id := v_nonprofit_id;

  insert into public.phil_thread_counters (thread_id, nonprofit_id)
  values (new.thread_id, v_nonprofit_id)
  on conflict (thread_id) do nothing;

  select c.last_seq into v_last
    from public.phil_thread_counters c
   where c.thread_id = new.thread_id
     for update;

  -- After the lock: a duplicate committed by the writer we waited on is visible.
  select m.seq into v_existing
    from public.phil_thread_messages m
   where m.thread_id = new.thread_id
     and m.idempotency_key = new.idempotency_key;
  if v_existing is not null then
    -- Consume nothing. The unique key refuses a plain insert; on conflict
    -- (thread_id, idempotency_key) do nothing skips it.
    new.seq := v_existing;
    return new;
  end if;

  update public.phil_thread_counters
     set last_seq = v_last + 1
   where thread_id = new.thread_id;
  new.seq := v_last + 1;
  return new;
end;
$function$;

comment on function _internal.phil_thread_message_assign_seq() is
  'BEFORE INSERT on phil_thread_messages: stamps the thread''s nonprofit_id and '
  'assigns the next per-thread seq under the counter row lock, gapless and in commit '
  'order. A duplicate idempotency_key consumes no seq. SECURITY INVOKER. 2026-10-13.';

create or replace function _internal.phil_thread_step_assign_org()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_nonprofit_id text;
begin
  select s.nonprofit_id into v_nonprofit_id
    from public.phil_sessions s
   where s.id = new.thread_id;
  if v_nonprofit_id is null then
    raise exception 'phil_thread_steps: thread % does not exist', new.thread_id
      using errcode = '23503';
  end if;
  new.nonprofit_id := v_nonprofit_id;

  if new.message_id is not null and not exists (
    select 1 from public.phil_thread_messages m
     where m.id = new.message_id
       and m.thread_id = new.thread_id
  ) then
    raise exception 'phil_thread_steps: message % is not in thread %', new.message_id, new.thread_id
      using errcode = '23503';
  end if;
  return new;
end;
$function$;

comment on function _internal.phil_thread_step_assign_org() is
  'BEFORE INSERT OR UPDATE on phil_thread_steps: stamps the thread''s nonprofit_id '
  'and refuses a message_id from another thread. SECURITY INVOKER. 2026-10-13.';

create or replace function _internal.phil_thread_keys_immutable()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_old jsonb := pg_catalog.to_jsonb(old);
  v_new jsonb := pg_catalog.to_jsonb(new);
  v_key text;
begin
  foreach v_key in array tg_argv loop
    if (v_old -> v_key) is distinct from (v_new -> v_key) then
      raise exception '%: % cannot change', tg_table_name, v_key
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$function$;

comment on function _internal.phil_thread_keys_immutable() is
  'BEFORE UPDATE guard: every column named in the trigger arguments is immutable. '
  'Used by the phil_thread_* tables. SECURITY INVOKER. 2026-10-13.';

revoke all on function _internal.phil_thread_message_assign_seq() from public, anon, authenticated, service_role;
revoke all on function _internal.phil_thread_step_assign_org() from public, anon, authenticated, service_role;
revoke all on function _internal.phil_thread_keys_immutable() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------------

drop trigger if exists phil_thread_messages_assign_seq on public.phil_thread_messages;
create trigger phil_thread_messages_assign_seq
  before insert on public.phil_thread_messages
  for each row execute function _internal.phil_thread_message_assign_seq();

drop trigger if exists phil_thread_messages_keys_immutable on public.phil_thread_messages;
create trigger phil_thread_messages_keys_immutable
  before update on public.phil_thread_messages
  for each row execute function _internal.phil_thread_keys_immutable(
    'id', 'thread_id', 'nonprofit_id', 'seq', 'turn_id', 'role', 'idempotency_key', 'created_at'
  );

drop trigger if exists phil_thread_messages_updated_at on public.phil_thread_messages;
create trigger phil_thread_messages_updated_at
  before update on public.phil_thread_messages
  for each row execute function public.update_updated_at_column();

drop trigger if exists phil_thread_steps_assign_org on public.phil_thread_steps;
create trigger phil_thread_steps_assign_org
  before insert or update on public.phil_thread_steps
  for each row execute function _internal.phil_thread_step_assign_org();

drop trigger if exists phil_thread_steps_keys_immutable on public.phil_thread_steps;
create trigger phil_thread_steps_keys_immutable
  before update on public.phil_thread_steps
  for each row execute function _internal.phil_thread_keys_immutable(
    'id', 'thread_id', 'nonprofit_id', 'turn_id', 'step', 'kind', 'idempotency_key', 'created_at'
  );

drop trigger if exists phil_thread_steps_updated_at on public.phil_thread_steps;
create trigger phil_thread_steps_updated_at
  before update on public.phil_thread_steps
  for each row execute function public.update_updated_at_column();

drop trigger if exists phil_thread_counters_keys_immutable on public.phil_thread_counters;
create trigger phil_thread_counters_keys_immutable
  before update on public.phil_thread_counters
  for each row execute function _internal.phil_thread_keys_immutable(
    'id', 'thread_id', 'nonprofit_id', 'created_at'
  );

drop trigger if exists phil_thread_counters_updated_at on public.phil_thread_counters;
create trigger phil_thread_counters_updated_at
  before update on public.phil_thread_counters
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 5. Row level security, grants, policies
-- ---------------------------------------------------------------------------

alter table public.phil_thread_counters enable row level security;
alter table public.phil_thread_messages enable row level security;
alter table public.phil_thread_steps enable row level security;

revoke all on table public.phil_thread_counters from public, anon, authenticated, service_role;
revoke all on table public.phil_thread_messages from public, anon, authenticated, service_role;
revoke all on table public.phil_thread_steps from public, anon, authenticated, service_role;

grant select, insert, update on table public.phil_thread_counters to service_role;
grant select, insert, update on table public.phil_thread_messages to service_role;
grant select, insert, update on table public.phil_thread_steps to service_role;
grant select on table public.phil_thread_messages to authenticated;
grant select on table public.phil_thread_steps to authenticated;

drop policy if exists phil_thread_messages_select_owner on public.phil_thread_messages;
create policy phil_thread_messages_select_owner on public.phil_thread_messages
  as permissive for select to authenticated
  using (
    deleted_at is null
    and exists (
      select 1 from public.phil_sessions s
       where s.id = phil_thread_messages.thread_id
         and s.user_id = (select auth.uid())
    )
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_thread_messages.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_thread_messages.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_thread_messages.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_thread_messages_select_owner on public.phil_thread_messages is
  'The thread owner reads live messages while holding an active seat in the thread''s '
  'org (active team row, active admin row, or owner). Writes are service role only. '
  '2026-10-13.';

drop policy if exists phil_thread_steps_select_owner on public.phil_thread_steps;
create policy phil_thread_steps_select_owner on public.phil_thread_steps
  as permissive for select to authenticated
  using (
    deleted_at is null
    and exists (
      select 1 from public.phil_sessions s
       where s.id = phil_thread_steps.thread_id
         and s.user_id = (select auth.uid())
    )
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_thread_steps.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_thread_steps.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_thread_steps.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_thread_steps_select_owner on public.phil_thread_steps is
  'The thread owner reads live steps while holding an active seat in the thread''s '
  'org (active team row, active admin row, or owner). Writes are service role only. '
  '2026-10-13.';

-- ---------------------------------------------------------------------------
-- 6. Fail closed: abort unless RLS, grants, policies and function ACLs are as stated
-- ---------------------------------------------------------------------------

do $$
declare
  v_tbl text;
  v_priv text;
  v_fn text;
begin
  foreach v_tbl in array array[
    'public.phil_thread_counters', 'public.phil_thread_messages', 'public.phil_thread_steps'
  ] loop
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
    foreach v_priv in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('authenticated', v_tbl, v_priv) then
        raise exception '%: authenticated holds %', v_tbl, v_priv;
      end if;
    end loop;
    if has_any_column_privilege('authenticated', v_tbl, 'INSERT')
       or has_any_column_privilege('authenticated', v_tbl, 'UPDATE') then
      raise exception '%: authenticated holds a column write privilege', v_tbl;
    end if;
    foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE'] loop
      if not has_table_privilege('service_role', v_tbl, v_priv) then
        raise exception '%: service_role lacks %', v_tbl, v_priv;
      end if;
    end loop;
    if exists (
      select 1 from pg_policy p
       where p.polrelid = v_tbl::regclass
         and (p.polroles = '{0}'::oid[]
              or 'anon'::regrole::oid = any (p.polroles)
              or p.polcmd <> 'r')
    ) then
      raise exception '%: a policy reaches PUBLIC or anon, or is not SELECT-only', v_tbl;
    end if;
  end loop;

  if has_table_privilege('authenticated', 'public.phil_thread_counters', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.phil_thread_counters', 'SELECT') then
    raise exception 'public.phil_thread_counters: authenticated holds SELECT';
  end if;
  if exists (select 1 from pg_policy p where p.polrelid = 'public.phil_thread_counters'::regclass) then
    raise exception 'public.phil_thread_counters: carries a policy; it must carry none';
  end if;
  if not has_table_privilege('authenticated', 'public.phil_thread_messages', 'SELECT')
     or not has_table_privilege('authenticated', 'public.phil_thread_steps', 'SELECT') then
    raise exception 'phil_thread_messages or phil_thread_steps: authenticated lost SELECT';
  end if;

  foreach v_fn in array array[
    '_internal.phil_thread_message_assign_seq()',
    '_internal.phil_thread_step_assign_org()',
    '_internal.phil_thread_keys_immutable()'
  ] loop
    if has_function_privilege('anon', v_fn, 'EXECUTE')
       or has_function_privilege('authenticated', v_fn, 'EXECUTE') then
      raise exception '%: executable by anon or authenticated', v_fn;
    end if;
    if exists (select 1 from pg_proc p where p.oid = v_fn::regprocedure and p.prosecdef) then
      raise exception '%: must be SECURITY INVOKER', v_fn;
    end if;
  end loop;

  if exists (
    select 1 from public.phil_thread_counters c
     where c.last_seq <> (
       select coalesce(max(m.seq), 0) from public.phil_thread_messages m where m.thread_id = c.thread_id
     )
  ) then
    raise exception 'phil_thread_counters: a counter does not equal its thread''s highest seq';
  end if;
  if exists (
    select 1 from (
      select m.thread_id, count(*) as n, max(m.seq) as hi
        from public.phil_thread_messages m group by m.thread_id
    ) g where g.n <> g.hi
  ) then
    raise exception 'phil_thread_messages: backfilled seq has a gap';
  end if;
end $$;
