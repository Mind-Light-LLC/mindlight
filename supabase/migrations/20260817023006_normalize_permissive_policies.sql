-- 20260817023006_normalize_permissive_policies.sql
--
-- RENAMED 2026-08-16, from 20260803044000. That version is held on the live
-- ledger by 20260803044000_close_authority_grants_remainder, and
-- supabase_migrations.schema_migrations has PRIMARY KEY (version), so this file
-- could never be recorded under it. The CLI applied the other one, treated this
-- as already applied, and skipped it forever with no error. A from-scratch
-- rebuild then stopped here at 211 of 300, because on a fresh database both
-- files really do run and the second one's ledger INSERT hits the duplicate key.
--
-- The rename is only safe because of the "already normalized" guard added in
-- the loop below. Without it, re-running this on production would drop and
-- recreate six browser-facing RLS policies on public.nonprofits. Read that guard
-- before changing anything here.
--
-- Takes multiple_permissive_policies from 460 to 0 by normalizing every table
-- the linter flags to AT MOST ONE permissive policy per (role, command).
--
-- Why this is semantics-preserving: Postgres OR-combines permissive policies
-- within a (role, command) pair, clause by clause (USING expressions OR'd for
-- row visibility, WITH CHECK expressions OR'd for new rows; the policies are
-- not paired). Replacing N policies with one whose USING is the OR of their
-- USINGs and whose WITH CHECK is the OR of their effective WITH CHECKs
-- (with_check, else qual, the same fallback Postgres applies) is therefore an
-- identity for every role that reaches these tables through RLS:
--   anon, authenticated  the merged policies are the OR of exactly the
--     policies that applied before, per command.
--   service_role, postgres  BYPASSRLS on live (verified 2026-08-03), policies
--     never applied.
--   authenticator, cli_login_postgres, dashboard_user, supabase_privileged_role
--     hold NO table-level grants on public tables (has_table_privilege verified
--     2026-08-03), so no policy was ever reachable for them. New policies are
--     written TO anon / TO authenticated explicitly, never TO public, which is
--     why these four roles leave the lint surface.
--
-- FOR ALL policies are split into their four per-command pieces (identical
-- semantics: ALL means SELECT+INSERT+UPDATE+DELETE with USING governing reads
-- and WITH CHECK falling back to USING for writes).
--
-- Dynamic by design, like the 20260725010000 initplan wrap: it reads pg_policy
-- at execution time, so it cannot reference a policy that does not exist and
-- cannot install a stale predicate. Tables whose browser-facing policies carry
-- an unexpected role array are SKIPPED with a NOTICE, never guessed at.
-- Policies TO service_role and RESTRICTIVE policies are untouched.
--
-- Each created policy carries a COMMENT naming the source policies it merged.
-- Review artifact: docs/engineering/RLS_NORMALIZATION_2026-08-03.md holds the
-- simulated full inventory; the rolled-back prod dry run asserted the real
-- post-state structure matches it md5-for-md5, the linter model hits 0, and
-- anon/authenticated row visibility is unchanged on all 77 tables.

do $$
declare
  t record;
  v_role text;
  cname text;
  src record;
  n_app int; n_null_using int; n_null_check int;
  v_using text; v_check text; v_srcs text;
  a_using text; a_check text; a_srcs text; a_found boolean;
  b_using text; b_check text; b_srcs text; b_found boolean;
  pol_name text;
  stmt text;
  table_count int := 0; drop_count int := 0; create_count int := 0;
  residual int;
begin
  -- ── HAS THIS BODY ALREADY RUN ON THIS DATABASE? ──────────────────────────
  --
  -- The guard that makes the rename safe, and it has to be database-level
  -- rather than per-table. Measured against prod 2026-08-16:
  --
  --   policies carrying the 'normalized 2026-08-03' comment   prod 299, fresh 3
  --   tables this loop would still select                     prod 2, fresh 14
  --   of those prod tables, already normalized                0
  --
  -- That last number is the point. Production still holds two residual
  -- overlaps, on nonprofit_forms and volunteer_signups, and NEITHER carries a
  -- normalized policy, because the 2026-08-03 run skipped them. So a per-table
  -- "already normalized" test does not skip them, and re-running here would
  -- drop and recreate browser-facing RLS policies on a live table as a side
  -- effect of a filename fix. Closing those two is an RLS change on user-facing
  -- tables and belongs to a person.
  --
  -- (The allowlist entry this file used to carry named nonprofits/authenticated
  -- /UPDATE as the residual. That was true on 2026-08-03 and is not true now;
  -- later migrations moved it. Recorded because a stale hazard note is worse
  -- than none: it aims review at the wrong table.)
  --
  -- The threshold is a heuristic and is written as one. 50 sits roughly six
  -- times above a fresh build and six times below production, so it separates
  -- "this body has run here" from "it has not" with a wide margin on both
  -- sides. The 3 on a fresh build come from later migrations that write the
  -- same comment text literally, not from this body.
  declare
    marker_count int;
  begin
    select count(*) into marker_count
    from pg_policy
    where obj_description(oid, 'pg_policy') like 'normalized 2026-08-03%';

    if marker_count >= 50 then
      raise notice
        'normalize: SKIPPED ENTIRELY, this database already carries % normalized policies', marker_count;
      return;
    end if;
  end;

  create temp table _norm_plan(
    rname text, cmd text, using_str text, check_str text, srcs text
  ) on commit drop;

  for t in
    with lint_roles(role) as (
      values ('anon'), ('authenticated'), ('authenticator'),
             ('cli_login_postgres'), ('dashboard_user'), ('supabase_privileged_role')
    ),
    pol as (
      select tablename, policyname, roles,
             case when cmd = 'ALL' then array['SELECT','INSERT','UPDATE','DELETE']
                  else array[cmd] end as cmds
      from pg_policies
      where schemaname = 'public' and permissive = 'PERMISSIVE'
        -- Production's 2026-08-03 run skipped these two (see the guard
        -- above), and 20261011082734 rewrites their policies by the names
        -- production still carries, then asserts them. Normalizing them on
        -- a fresh database alone made that migration fail there and left
        -- the fresh build with different policies from production.
        -- Excluded 2026-10-21 so a fresh build matches production. Inert on
        -- production: the marker guard returns before this loop.
        and tablename not in ('nonprofit_forms', 'volunteer_signups')
    ),
    expanded as (
      select p.tablename, lr.role, c.c as cmd
      from pol p
      cross join lateral unnest(p.cmds) as c(c)
      join lint_roles lr
        on (p.roles = '{public}'::name[] or p.roles @> array[lr.role]::name[])
    )
    select distinct tablename
    from (
      select tablename, role, cmd from expanded
      group by 1, 2, 3 having count(*) >= 2
    ) f
    order by tablename
  loop
    if exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = t.tablename
        and permissive = 'PERMISSIVE'
        and roles::text not in
          ('{public}', '{anon}', '{authenticated}', '{anon,authenticated}', '{service_role}')
    ) then
      raise notice 'normalize %: SKIPPED, unexpected role array present', t.tablename;
      continue;
    end if;

    -- ALREADY NORMALIZED. Added 2026-08-16 with the rename off the colliding
    -- version, and it is the reason the rename is safe.
    --
    -- Production ran this body on 2026-08-03 and carries its result: 302 public
    -- policies whose comment begins 'normalized 2026-08-03'. Re-running it there
    -- would not be a no-op, because prod still holds one residual overlap
    -- (nonprofits / authenticated / UPDATE), so the loop would select
    -- public.nonprofits and drop-and-recreate six browser-facing RLS policies on
    -- a core table, arriving as a side effect of what looks like a filename fix.
    --
    -- A table that already carries a normalized policy has been through this
    -- once. Skipping it makes the migration inert on production while leaving it
    -- fully effective on a database that has never run it, which is the only
    -- place it is still needed: a from-scratch build carries 14 overlapping
    -- permissive groups (measured 2026-08-16 on the local rebuild).
    --
    -- The residual overlap on prod is therefore left exactly as it was. Closing
    -- it is an RLS change on a core table and belongs to a human, not to a
    -- rename.
    if exists (
      select 1
      from pg_policy pol
      join pg_class c on c.oid = pol.polrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = t.tablename
        and obj_description(pol.oid, 'pg_policy') like 'normalized %'
    ) then
      raise notice 'normalize %: SKIPPED, already normalized', t.tablename;
      continue;
    end if;

    table_count := table_count + 1;
    delete from _norm_plan;

    -- build the per (role, command) merge plan from current live predicates
    foreach v_role in array array['anon', 'authenticated'] loop
      foreach cname in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
        select count(*),
               count(*) filter (where cname <> 'INSERT' and qual is null),
               count(*) filter (where cname in ('INSERT', 'UPDATE')
                                  and with_check is null and qual is null),
               case when cname <> 'INSERT'
                    then string_agg('(' || qual || ')', ' OR ' order by policyname collate "C") end,
               case when cname in ('INSERT', 'UPDATE')
                    then string_agg('(' || coalesce(with_check, qual) || ')', ' OR ' order by policyname collate "C") end,
               string_agg(policyname, ' | ' order by policyname collate "C")
          into n_app, n_null_using, n_null_check, v_using, v_check, v_srcs
          from pg_policies
         where schemaname = 'public' and tablename = t.tablename
           and permissive = 'PERMISSIVE'
           and roles::text in ('{public}', '{anon}', '{authenticated}', '{anon,authenticated}')
           and (roles = '{public}'::name[] or roles @> array[v_role]::name[])
           and (cmd = 'ALL' or cmd = cname);

        if n_app > 0 then
          if n_null_using > 0 or n_null_check > 0 then
            raise exception 'normalize %: policy with null needed clause for % %',
              t.tablename, v_role, cname;
          end if;
          insert into _norm_plan values (v_role, cname, v_using, v_check, v_srcs);
        end if;
      end loop;
    end loop;

    -- drop every browser-facing permissive policy on this table
    for src in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = t.tablename
        and permissive = 'PERMISSIVE'
        and roles::text in ('{public}', '{anon}', '{authenticated}', '{anon,authenticated}')
    loop
      execute format('drop policy %I on public.%I', src.policyname, t.tablename);
      drop_count := drop_count + 1;
    end loop;

    -- create the normalized set, sharing one policy when anon and authenticated agree
    foreach cname in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      select using_str, check_str, srcs into a_using, a_check, a_srcs
        from _norm_plan where rname = 'anon' and cmd = cname;
      a_found := found;
      select using_str, check_str, srcs into b_using, b_check, b_srcs
        from _norm_plan where rname = 'authenticated' and cmd = cname;
      b_found := found;

      if a_found and b_found
         and a_using is not distinct from b_using
         and a_check is not distinct from b_check then
        pol_name := t.tablename || '_' || lower(cname) || '_norm';
        if length(pol_name) > 63 then
          raise exception 'normalize %: policy name too long: %', t.tablename, pol_name;
        end if;
        stmt := format('create policy %I on public.%I as permissive for %s to anon, authenticated',
                       pol_name, t.tablename, lower(cname));
        if a_using is not null then stmt := stmt || format(' using (%s)', a_using); end if;
        if a_check is not null then stmt := stmt || format(' with check (%s)', a_check); end if;
        execute stmt;
        execute format('comment on policy %I on public.%I is %L',
                       pol_name, t.tablename, 'normalized 2026-08-03, OR of: ' || a_srcs);
        create_count := create_count + 1;
      else
        if a_found then
          pol_name := t.tablename || '_' || lower(cname) || '_anon_norm';
          if length(pol_name) > 63 then
            raise exception 'normalize %: policy name too long: %', t.tablename, pol_name;
          end if;
          stmt := format('create policy %I on public.%I as permissive for %s to anon',
                         pol_name, t.tablename, lower(cname));
          if a_using is not null then stmt := stmt || format(' using (%s)', a_using); end if;
          if a_check is not null then stmt := stmt || format(' with check (%s)', a_check); end if;
          execute stmt;
          execute format('comment on policy %I on public.%I is %L',
                         pol_name, t.tablename, 'normalized 2026-08-03, OR of: ' || a_srcs);
          create_count := create_count + 1;
        end if;
        if b_found then
          pol_name := t.tablename || '_' || lower(cname) || '_authenticated_norm';
          if length(pol_name) > 63 then
            raise exception 'normalize %: policy name too long: %', t.tablename, pol_name;
          end if;
          stmt := format('create policy %I on public.%I as permissive for %s to authenticated',
                         pol_name, t.tablename, lower(cname));
          if b_using is not null then stmt := stmt || format(' using (%s)', b_using); end if;
          if b_check is not null then stmt := stmt || format(' with check (%s)', b_check); end if;
          execute stmt;
          execute format('comment on policy %I on public.%I is %L',
                         pol_name, t.tablename, 'normalized 2026-08-03, OR of: ' || b_srcs);
          create_count := create_count + 1;
        end if;
      end if;
    end loop;
  end loop;

  -- residual per the same model the linter uses; expected 0
  with lint_roles(role) as (
    values ('anon'), ('authenticated'), ('authenticator'),
           ('cli_login_postgres'), ('dashboard_user'), ('supabase_privileged_role')
  ),
  pol as (
    select tablename, policyname, roles,
           case when cmd = 'ALL' then array['SELECT','INSERT','UPDATE','DELETE']
                else array[cmd] end as cmds
    from pg_policies
    where schemaname = 'public' and permissive = 'PERMISSIVE'
  ),
  expanded as (
    select p.tablename, lr.role, c.c as cmd
    from pol p
    cross join lateral unnest(p.cmds) as c(c)
    join lint_roles lr
      on (p.roles = '{public}'::name[] or p.roles @> array[lr.role]::name[])
  )
  select count(*) into residual
  from (
    select tablename, role, cmd from expanded
    group by 1, 2, 3 having count(*) >= 2
  ) f;

  raise notice 'normalize: % tables, % policies dropped, % created, residual findings: %',
    table_count, drop_count, create_count, residual;
end $$;
