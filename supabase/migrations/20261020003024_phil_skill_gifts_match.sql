-- AO2: the first per-skill database identity, for the "Match gifts to the books"
-- task (starter id gifts-matched-to-books). Additive; RLS stays on everywhere.
--
-- Decisions (docs/engineering/AGENT_EXECUTION_IDENTITY.md):
--   2026-09-04  agents run as a dedicated, NOINHERIT role per skill, named in
--               its own policies (membership of authenticated buys no reach).
--   2026-10-19  the run switches to that role inside ONE transaction with
--               SET LOCAL ROLE and server-set claims (set_config(..., true)),
--               so the role and the claims both end with the transaction.
--               No new signing secret.
--
-- Live shape this is written against (probed read-only on prod 2026-10-20):
--   * nonprofit_id is TEXT (a slug) on every table here, so no uuid casts.
--   * donations: 4 policies, all _norm, all keyed on auth.uid().
--   * financial_transactions: 4 policies, all TO public, all
--     user_has_capability(nonprofit_id, ...), which resolves the caller only
--     through auth.uid() and is not executable by PUBLIC.
--   * nonprofit_member_tasks: INSERT policy needs assigner = auth.uid(); no
--     foreign keys at all, so the WITH CHECK below is its only integrity guard.
-- None of those existing policies is altered. The role gets NEW policies that
-- name only it, plus RESTRICTIVE policies so a TO public policy can never widen
-- its reach past the claimed org.
--
-- Claims: request.jwt.claims carries role, org, run, assigner and exp. It
-- carries NO sub, so auth.uid() is null for the skill role and every existing
-- uid-based policy (including the TO public ones above) grants it nothing.
--
-- Connection (decided 2026-10-19, option C): runs connect as one of two shared
-- Phil logins, phil_runner_a and phil_runner_b (two, so a password can rotate
-- with no gap). Each is LOGIN, NOINHERIT, never admin or service role, holds no
-- table grant of its own, and is a SET-only member of the NOLOGIN skill roles
-- and nothing else. RESET ROLE inside a run therefore lands on a role with no
-- reach. The migration sets NO password: with none, the login cannot
-- authenticate. Dishant sets one and the Edge secret PHIL_RUNNER_DB_URL.
-- No `any`, no em dashes.

-- ---------------------------------------------------------------------------
-- 1. Roles
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'phil_skill_gifts_match') then
    create role phil_skill_gifts_match nologin noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'phil_runner_a') then
    create role phil_runner_a login noinherit nobypassrls nocreatedb nocreaterole;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'phil_runner_b') then
    create role phil_runner_b login noinherit nobypassrls nocreatedb nocreaterole;
  end if;
end $$;

comment on role phil_skill_gifts_match is
  'Per-skill identity for the Match gifts to the books task. NOLOGIN, NOINHERIT, not in any default ACL. Reached only by SET LOCAL ROLE from phil_runner_a or phil_runner_b inside one run transaction, with server-set claims (role, org, run, assigner, exp).';
comment on role phil_runner_a is
  'Shared Phil runner login (pair with phil_runner_b for password rotation). NOINHERIT, no table grants, SET-only member of phil_skill_* roles only. Password set by a human, never in a migration.';
comment on role phil_runner_b is
  'Shared Phil runner login (pair with phil_runner_a for password rotation). NOINHERIT, no table grants, SET-only member of phil_skill_* roles only. Password set by a human, never in a migration.';

-- SET only: a runner can switch to the skill role but never holds its
-- privileges itself.
grant phil_skill_gifts_match to phil_runner_a with inherit false, set true;
grant phil_skill_gifts_match to phil_runner_b with inherit false, set true;

grant usage on schema public to phil_skill_gifts_match;

-- ---------------------------------------------------------------------------
-- 2. Claim readers. INVOKER, fixed search_path, executable by the skill role
--    only (functions are born executable by PUBLIC, so revoke first).
-- ---------------------------------------------------------------------------

-- The run's org, or NULL unless every claim holds: minted for the CURRENT role,
-- a run id, an org, and an exp in the future no more than 300 seconds out.
create or replace function public.phil_skill_run_org()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when c ->> 'role' = current_user
      and coalesce(c ->> 'run', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and nullif(c ->> 'org', '') is not null
      and coalesce(c ->> 'exp', '') ~ '^[0-9]{1,12}$'
      and (c ->> 'exp')::bigint > extract(epoch from pg_catalog.now())
      and (c ->> 'exp')::bigint <= extract(epoch from pg_catalog.now()) + 300
    then c ->> 'org'
  end
  from (select nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb as c) s
$$;

-- The person a member task is assigned FROM (the install's added_by), under the
-- same claim checks, or NULL.
create or replace function public.phil_skill_run_assigner()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when public.phil_skill_run_org() is not null
      and coalesce(c ->> 'assigner', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (c ->> 'assigner')::uuid
  end
  from (select nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb as c) s
$$;

revoke all on function public.phil_skill_run_org() from public, anon, authenticated, service_role, phil_runner_a, phil_runner_b;
revoke all on function public.phil_skill_run_assigner() from public, anon, authenticated, service_role, phil_runner_a, phil_runner_b;
grant execute on function public.phil_skill_run_org() to phil_skill_gifts_match;
grant execute on function public.phil_skill_run_assigner() to phil_skill_gifts_match;

comment on function public.phil_skill_run_org() is
  'Per-skill role claim reader: the run org when role = current_user, run is a uuid, and exp is in (now, now + 300s]; else NULL.';
comment on function public.phil_skill_run_assigner() is
  'Per-skill role claim reader: the assigner uuid under the same claim checks as phil_skill_run_org(); else NULL.';

-- ---------------------------------------------------------------------------
-- 3. Grants: exactly the columns the task declares, per table
-- ---------------------------------------------------------------------------

grant select (id, nonprofit_id, amount, deposit_date) on public.donations to phil_skill_gifts_match;
grant select (id, nonprofit_id, amount, transaction_date, reconciled_at)
  on public.financial_transactions to phil_skill_gifts_match;
grant select (profile_id, nonprofit_id, status, full_name) on public.nonprofit_team to phil_skill_gifts_match;
-- financial_transactions' four TO public policies call user_has_capability for
-- every role that reads the table, and PUBLIC may not execute it, so without
-- this grant every skill read fails "permission denied for function" (measured
-- in supabase/tests/philSkillGiftsMatch). With no sub claim auth.uid() is null
-- and the function returns false, so the grant adds no reach; the RESTRICTIVE
-- policy below pins the org even if a sub ever appeared.
grant execute on function public.user_has_capability(text, text) to phil_skill_gifts_match;
-- The one write. id is granted so a run can derive it from its step key
-- (uuidFromKey), which makes a replayed step hit the primary key instead of
-- writing twice. source and status are not granted: they take their defaults
-- ('teammate', 'open') and the policy pins them.
grant insert (id, nonprofit_id, assigner_profile_id, assignee_profile_id, title, body, priority, due_date)
  on public.nonprofit_member_tasks to phil_skill_gifts_match;

-- ---------------------------------------------------------------------------
-- 4. Policies that name only the skill role
-- ---------------------------------------------------------------------------

drop policy if exists donations_skill_gifts_match_select on public.donations;
create policy donations_skill_gifts_match_select on public.donations
  for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()));

drop policy if exists donations_skill_gifts_match_org on public.donations;
create policy donations_skill_gifts_match_org on public.donations
  as restrictive for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()));

drop policy if exists financial_transactions_skill_gifts_match_select on public.financial_transactions;
create policy financial_transactions_skill_gifts_match_select on public.financial_transactions
  for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()));

-- financial_transactions carries TO public policies; this keeps them from ever
-- widening the skill role past the claimed org.
drop policy if exists financial_transactions_skill_gifts_match_org on public.financial_transactions;
create policy financial_transactions_skill_gifts_match_org on public.financial_transactions
  as restrictive for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()));

drop policy if exists nonprofit_team_skill_gifts_match_select on public.nonprofit_team;
create policy nonprofit_team_skill_gifts_match_select on public.nonprofit_team
  for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()) and status = 'active');

drop policy if exists nonprofit_team_skill_gifts_match_org on public.nonprofit_team;
create policy nonprofit_team_skill_gifts_match_org on public.nonprofit_team
  as restrictive for select to phil_skill_gifts_match
  using (nonprofit_id = (select public.phil_skill_run_org()));

-- A teammate task in the claimed org, from the install's added_by, to an active
-- teammate of that org, as source teammate and status open. Both people are
-- checked against nonprofit_team under the skill role's own policies above.
drop policy if exists nonprofit_member_tasks_skill_gifts_match_insert on public.nonprofit_member_tasks;
create policy nonprofit_member_tasks_skill_gifts_match_insert on public.nonprofit_member_tasks
  for insert to phil_skill_gifts_match
  with check (
    nonprofit_id = (select public.phil_skill_run_org())
    and assigner_profile_id = (select public.phil_skill_run_assigner())
    and source = 'teammate'
    and status = 'open'
    and work_item_id is null
    and completed_at is null
    and exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = nonprofit_member_tasks.nonprofit_id
        and t.profile_id = nonprofit_member_tasks.assigner_profile_id
        and t.status = 'active'
    )
    and exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = nonprofit_member_tasks.nonprofit_id
        and t.profile_id = nonprofit_member_tasks.assignee_profile_id
        and t.status = 'active'
    )
  );
