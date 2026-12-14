-- 20261013181826_phil_promises.sql
--
-- Allocated by: npm run migrations:new -- phil_promises (disk scan; the version was
-- then confirmed absent from the live supabase_migrations.schema_migrations ledger).
--
-- WHY. Phil v1 program, workstream C1 (docs/product/PHIL_V1_PROGRAM.md), five-day
-- slice 2. When Phil commits to a future action ("I will tell you when your Kindful
-- donors are in"), that commitment must be a structured row a job is accountable
-- for, not a sentence that evaporates with the turn. The production proof is
-- "open promises with no owning job: 0", and C2 renders every status sentence from
-- this row plus its owning job's state, never from free text.
--
-- WHAT THIS ADDS (additive only, nothing existing is altered):
--   public.phil_promises   one row per promise: what Phil said (statement), for whom
--                          (nonprofit_id, user_id, thread_id), when it is due
--                          (due_at), the phil_jobs row that will keep it
--                          (owner_job_id), and where it was said (source_turn_id).
--                          status open | kept | broken | cancelled. kept_at is set
--                          exactly when status is kept (CHECK).
--
-- WHO WRITES. phil-job-worker marks a promise kept when the job carrying its id in
-- payload.promiseId completes (and did not hand off to a continuation), and broken
-- when that job fails with no retry left. Recording happens server side alongside
-- the worker-lane enqueue, which only service_role can do (20261007040427). So the
-- browser never writes this table.
--
-- thread_id is text because public.phil_turns.session_id is text on prod (read
-- 2026-10-13). source_turn_id is a phil_turns id (uuid). Neither carries a foreign
-- key: turns and sessions are pruned on their own schedule, and a promise outlives
-- the turn that made it. owner_job_id references phil_jobs(id) on delete set null,
-- so a reaped job leaves an unowned open promise, which the C1 proof counts.
--
-- MEMBERSHIP. The same strict inlined predicate as 20261012121554_phil_notifications
-- (active nonprofit_team row, active nonprofit_admins row, or nonprofits.owner_id),
-- chosen over _internal.is_member_of_tenant because that helper also admits status
-- NULL and 'approved' seats. Promises are org work, not personal reach, so any
-- active seat in the org may read them.
--
-- WHO MAY REACH WHAT:
--   anon           nothing. Every privilege revoked; no policy names anon.
--   authenticated  SELECT of live rows (deleted_at is null) of an org where they hold
--                  an active seat. No INSERT, UPDATE or DELETE, no policy for them.
--   service_role   SELECT, INSERT, UPDATE, DELETE (bypasses RLS). The only writer.
--
-- BORN-OPEN DEFAULTS. On prod pg_default_acl grants every new public table to anon
-- and authenticated. This file revokes everything, grants back exactly the above,
-- and the final DO block fails the migration if any of that did not hold.
--
-- DEPLOY. Do not apply from a cell. The founder applies it, verifies by object, then
-- npm run types:supabase. The worker hook fails soft while the table is absent: a
-- promise write error is logged and never fails or retries a job.
--
-- ROLLBACK (only before any reader ships; it drops data):
--   drop table if exists public.phil_promises;
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.

create table if not exists public.phil_promises (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id text
    constraint phil_promises_thread_id_length
    check (thread_id is null or char_length(thread_id) between 1 and 200),
  statement text not null
    constraint phil_promises_statement_length
    check (char_length(btrim(statement)) between 1 and 500),
  kind text not null default 'follow_up'
    constraint phil_promises_kind_shape
    check (kind ~ '^[a-z][a-z0-9_]{0,39}$'),
  due_at timestamptz,
  status text not null default 'open'
    constraint phil_promises_status_check
    check (status in ('open', 'kept', 'broken', 'cancelled')),
  owner_job_id uuid references public.phil_jobs(id) on delete set null,
  kept_at timestamptz,
  source_turn_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_promises_kept_at_matches_status
    check ((status = 'kept') = (kept_at is not null))
);

comment on table public.phil_promises is
  'Phil promise ledger (Phil v1 C1). One row per commitment Phil made to a person, '
  'owned by the phil_jobs row that will keep it. Written only by the service role; '
  'any active seat in the org reads it. Status sentences are rendered from this row '
  'plus the owning job state. 2026-10-13.';
comment on column public.phil_promises.statement is
  'What Phil said, plain, as said (for example: I will tell you when your Kindful donors are in).';
comment on column public.phil_promises.kind is
  'Snake-case promise kind (for example connector_import, follow_up). Shape-checked, not enumerated.';
comment on column public.phil_promises.owner_job_id is
  'The phil_jobs row that keeps this promise. Chained jobs carry the promise id in '
  'payload.promiseId; only the final link marks it kept.';
comment on column public.phil_promises.thread_id is
  'The Phil conversation (phil_turns.session_id, text). No foreign key: sessions are pruned separately.';
comment on column public.phil_promises.source_turn_id is
  'The phil_turns row in which the promise was made. No foreign key: turns are pruned separately.';

create index if not exists phil_promises_owner_job
  on public.phil_promises (owner_job_id);

create index if not exists phil_promises_org_status_due
  on public.phil_promises (nonprofit_id, status, due_at);

create index if not exists phil_promises_open_due
  on public.phil_promises (due_at)
  where status = 'open' and deleted_at is null;

alter table public.phil_promises enable row level security;

drop trigger if exists phil_promises_updated_at on public.phil_promises;
create trigger phil_promises_updated_at
  before update on public.phil_promises
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_promises from public;
revoke all on table public.phil_promises from anon;
revoke all on table public.phil_promises from authenticated;
revoke all on table public.phil_promises from service_role;
grant select on table public.phil_promises to authenticated;
grant select, insert, update, delete on table public.phil_promises to service_role;

drop policy if exists phil_promises_select_member on public.phil_promises;
create policy phil_promises_select_member on public.phil_promises
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_promises.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_promises.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_promises.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_promises_select_member on public.phil_promises is
  'Any active seat in the org (active team row, active admin row, or owner) reads the '
  'org''s live promises. Writes are service role only. 2026-10-13.';

-- Fail closed: abort unless RLS, grants and policies are exactly as stated.
do $$
declare
  v_tbl constant text := 'public.phil_promises';
  v_priv text;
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
      raise exception '%: authenticated holds %', v_tbl, v_priv;
    end if;
  end loop;
  if has_any_column_privilege('authenticated', v_tbl, 'INSERT')
     or has_any_column_privilege('authenticated', v_tbl, 'UPDATE') then
    raise exception '%: authenticated holds a column write privilege', v_tbl;
  end if;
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
            or p.polcmd <> 'r')
  ) then
    raise exception '%: a policy reaches PUBLIC or anon, or is not SELECT-only', v_tbl;
  end if;
end $$;
