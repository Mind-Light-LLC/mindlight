-- 20261009233227_toolhouse_reader.sql
--
-- Allocated by: npm run migrations:new -- toolhouse-reader
--
-- WHAT. A read-only boundary for the internal toolhouse (mindlight-internal-gtm):
-- one role, toolhouse_reader, that can read a short allowlist of columns on seven
-- product tables, plus three invoker-rights views in a new `toolhouse` schema that
-- give those columns their shape. Nothing else.
--
-- WHY. docs/engineering/TOOLHOUSE_DATA_BOUNDARY_PROPOSAL.md, mechanism (a),
-- approved by Dishant on 2026-10-09 with the nine defaults recorded in that doc's
-- "Decisions (2026-10-09)" section. The boundary is the Postgres catalog: column
-- grants plus one SELECT policy per table naming only this role. A bug or prompt
-- injection in the toolhouse cannot read a donor record because the privilege is
-- absent, and that claim is checkable from pg_catalog
-- (scripts/ops/toolhouse_reader_verify.sql).
--
-- TIER: RED. Adds RLS policies to product tables (grants and team included) and
-- creates a future credentialed path into the customer database. Writing it was
-- approved; APPLYING it is Dishant's separate go. Apply it alone, then run
-- scripts/ops/toolhouse_reader_verify.sql before login is ever enabled.
--
-- NO LOGIN, NO PASSWORD. The role is created NOLOGIN. Login and its password are
-- set out of band, once, by Dishant, straight into the toolhouse's own AWS
-- account secret store. Never in git.
--
-- WHAT THIS DOES NOT CLOSE (see the doc, "Findings from building the migration"):
--   * default_transaction_read_only is a session default the role can override
--     (BEGIN READ WRITE). The write boundary is the absence of write grants.
--   * PUBLIC holds USAGE on schema `net` and all privileges on
--     net.http_request_queue and net._http_response on prod (read 2026-10-09).
--     Every role inherits that, this one included, and Postgres has no per-role
--     deny. Login must stay disabled until a separate cell narrows those grants.
--   * PUBLIC EXECUTE on functions is a global default. This migration creates no
--     functions, and the verify script fails if the toolhouse schema ever holds one.
--
-- Rollback: scripts/ops/toolhouse_reader_rollback.sql (one transaction, no data).

-- 1. The role. NOLOGIN; no superuser, no bypassrls, no inherit.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'toolhouse_reader') then
    create role toolhouse_reader
      nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls noreplication;
  end if;
end
$$;

alter role toolhouse_reader set default_transaction_read_only = on;
alter role toolhouse_reader set statement_timeout = '5s';
alter role toolhouse_reader connection limit 2;

-- Let the migration owner SET ROLE to the reader, and nothing more, so verify
-- step 5 (`begin; set local role toolhouse_reader; ...; rollback;`) can run before
-- login exists. On prod createrole_self_grant is empty, so the creator holds ADMIN
-- without SET (read 2026-10-09). INHERIT FALSE: postgres gains no privilege from
-- this. The direction is postgres -> member of toolhouse_reader; the reader gains
-- nothing. Same shape as finance_pledge_creator (20260910204700).
do $$
begin
  if current_setting('server_version_num')::int >= 160000 then
    execute format('grant toolhouse_reader to %I with inherit false, set true', current_user);
  else
    execute format('grant toolhouse_reader to %I', current_user);
  end if;
end
$$;

-- 2. The schema. New, so no pg_default_acl row covers it (public's default ACL
--    grants anon and authenticated on every new relation; this schema is outside it).
create schema if not exists toolhouse;
revoke all on schema toolhouse from public, anon, authenticated;
grant usage on schema toolhouse to toolhouse_reader;

-- Born-open traps, stated explicitly for this schema. Today no default ACL row
-- exists for `toolhouse` and none is global, so the table and sequence revokes are
-- declarations that a later default grant would have to undo on purpose. The
-- function revoke cannot remove the global PUBLIC EXECUTE default; the real guard
-- is that this schema holds no functions, which the verify script checks.
alter default privileges in schema toolhouse revoke all on tables from public, anon, authenticated;
alter default privileges in schema toolhouse revoke all on sequences from public, anon, authenticated;
alter default privileges in schema toolhouse revoke all on functions from public, anon, authenticated;

-- 3. Column grants: the real boundary. REVOKE ALL first so the grant set is
--    exactly this list, whatever a previous partial run left behind.
revoke all on public.nonprofits from toolhouse_reader;
revoke all on public.nonprofit_team from toolhouse_reader;
revoke all on public.nonprofit_ai_monthly_usage from toolhouse_reader;
revoke all on public.nonprofit_grant_applications from toolhouse_reader;
revoke all on public.nonprofit_dashboard_provisioning from toolhouse_reader;
revoke all on public.onboarding_runs from toolhouse_reader;
revoke all on public.org_feature_flags from toolhouse_reader;

grant select (id, name, ein_norm, website_url, city, state, plan_type, subscription_status,
  trial_ends_at, onboarding_status, verification_status, owner_id, created_at, last_profile_update)
  on public.nonprofits to toolhouse_reader;
grant select (nonprofit_id, status) on public.nonprofit_team to toolhouse_reader;
grant select (nonprofit_id, month_start, request_count, last_request_at)
  on public.nonprofit_ai_monthly_usage to toolhouse_reader;
grant select (nonprofit_id, status, updated_at) on public.nonprofit_grant_applications to toolhouse_reader;
grant select (nonprofit_id, flow_mode, launch_gate_state, ready_for_dashboard_at)
  on public.nonprofit_dashboard_provisioning to toolhouse_reader;
grant select (nonprofit_id, stage, completed_at, deleted_at) on public.onboarding_runs to toolhouse_reader;
grant select (nonprofit_id, flag_key, enabled, deleted_at) on public.org_feature_flags to toolhouse_reader;

-- 4. One SELECT policy per table, TO toolhouse_reader only. Created only when
--    absent, so a re-run never stacks a second copy.
--    nonprofit_dashboard_provisioning keeps `using (true)` on purpose: that table
--    also carries a TO public policy whose subquery reads nonprofit_admins, which
--    this role cannot read. A constant-true permissive policy folds that OR away;
--    a narrower predicate here would make every read raise permission denied
--    (reproduced on a throwaway cluster 2026-10-09).
do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('nonprofits', 'true'),
      ('nonprofit_team', 'status = ''active'''),
      ('nonprofit_ai_monthly_usage', 'true'),
      ('nonprofit_grant_applications', 'true'),
      ('nonprofit_dashboard_provisioning', 'true'),
      ('onboarding_runs', 'deleted_at is null'),
      ('org_feature_flags', 'deleted_at is null')
    ) as t(tbl, qual)
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = spec.tbl
        and policyname = 'toolhouse_reader_select'
    ) then
      execute format(
        'create policy toolhouse_reader_select on public.%I for select to toolhouse_reader using (%s)',
        spec.tbl, spec.qual
      );
    end if;
  end loop;
end
$$;

-- 5. Views: shape only, invoker rights, so every read is checked as
--    toolhouse_reader against the grants and policies above. A definer view owned
--    by postgres (rolbypassrls) would read every row.
--    The team, run and flag filters repeat the policy predicates so the owner and
--    the role compute the same numbers (verify step 5 compares them).
create or replace view toolhouse.org_status
  with (security_invoker = true, security_barrier = true) as
select n.id as nonprofit_id, n.name, n.ein_norm, n.website_url, n.city, n.state,
       n.plan_type, n.subscription_status, n.trial_ends_at, n.onboarding_status,
       n.verification_status, (n.owner_id is not null) as is_claimed,
       n.created_at, n.last_profile_update
from public.nonprofits n
where n.owner_id is not null
   or n.onboarding_status <> 'listed'
   or n.subscription_status <> 'inactive'
   or n.trial_ends_at is not null
   or exists (
     select 1 from public.nonprofit_team t
     where t.nonprofit_id = n.id and t.status = 'active'
   );

create or replace view toolhouse.org_activity
  with (security_invoker = true, security_barrier = true) as
select s.nonprofit_id,
  (select count(*) from public.nonprofit_team t
     where t.nonprofit_id = s.nonprofit_id and t.status = 'active') as active_team_members,
  (select max(u.last_request_at) from public.nonprofit_ai_monthly_usage u
     where u.nonprofit_id = s.nonprofit_id) as last_phil_request_at,
  (select coalesce(sum(u.request_count), 0) from public.nonprofit_ai_monthly_usage u
     where u.nonprofit_id = s.nonprofit_id
       and u.month_start >= date_trunc('month', now()) - interval '2 months') as phil_requests_3mo,
  (select count(*) from public.nonprofit_grant_applications g
     where g.nonprofit_id = s.nonprofit_id and g.status = 'in_progress') as grant_apps_in_progress,
  (select count(*) from public.nonprofit_grant_applications g
     where g.nonprofit_id = s.nonprofit_id and g.status <> 'in_progress') as grant_apps_past_draft,
  (select max(g.updated_at) from public.nonprofit_grant_applications g
     where g.nonprofit_id = s.nonprofit_id) as last_grant_app_update
from toolhouse.org_status s;

create or replace view toolhouse.org_onboarding
  with (security_invoker = true, security_barrier = true) as
select s.nonprofit_id, p.flow_mode, p.launch_gate_state, p.ready_for_dashboard_at,
  (select r.stage from public.onboarding_runs r
     where r.nonprofit_id = s.nonprofit_id and r.deleted_at is null
     order by r.completed_at desc nulls first limit 1) as latest_run_stage,
  (select array_agg(f.flag_key order by f.flag_key) from public.org_feature_flags f
     where f.nonprofit_id = s.nonprofit_id and f.enabled and f.deleted_at is null) as enabled_flags
from toolhouse.org_status s
left join public.nonprofit_dashboard_provisioning p on p.nonprofit_id = s.nonprofit_id;

-- 6. View grants: revoke the browser roles and PUBLIC explicitly, then grant the
--    one reader.
revoke all on toolhouse.org_status, toolhouse.org_activity, toolhouse.org_onboarding
  from public, anon, authenticated;
grant select on toolhouse.org_status, toolhouse.org_activity, toolhouse.org_onboarding
  to toolhouse_reader;

-- 7. Refuse to finish if the role is wider than designed. Login is NOT checked:
--    once Dishant enables it out of band, a re-run must still succeed.
do $$
declare
  r pg_roles%rowtype;
begin
  select * into r from pg_roles where rolname = 'toolhouse_reader';
  if r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb
     or r.rolreplication or r.rolinherit then
    raise exception 'toolhouse_reader must be nosuperuser nobypassrls nocreaterole nocreatedb noreplication noinherit'
      using errcode = '42501';
  end if;
  if exists (select 1 from pg_auth_members where member = r.oid) then
    raise exception 'toolhouse_reader must not be a member of any role' using errcode = '42501';
  end if;
  if exists (
    select 1 from information_schema.table_privileges
    where grantee = 'toolhouse_reader' and privilege_type <> 'SELECT'
  ) then
    raise exception 'toolhouse_reader holds a non-SELECT table privilege' using errcode = '42501';
  end if;
  if exists (select 1 from pg_proc where pronamespace = 'toolhouse'::regnamespace) then
    raise exception 'schema toolhouse must hold no functions' using errcode = '42501';
  end if;
end
$$;

comment on schema toolhouse is
  'Read-only shapes for the internal toolhouse. Never add to PostgREST exposed schemas. See docs/engineering/TOOLHOUSE_DATA_BOUNDARY_PROPOSAL.md';
comment on role toolhouse_reader is
  'Toolhouse read-only reader. NOLOGIN until Dishant enables it out of band. Column grants on seven product tables only.';
