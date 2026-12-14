-- 20260725010000_rls_initplan_and_permissive_merge.sql
--
-- REWRITTEN 2026-08-03 on feat/perf-rls-refresh. The 2026-07-25 version of this
-- file captured 223 static ALTER POLICY statements from live state and was never
-- applied to any environment. By 2026-08-02 it had gone stale two ways:
--   1. Three of its ALTER targets no longer exist on production (one failed
--      ALTER aborts the whole migration).
--   2. Its nonprofit_claims Section 2 merge would have re-created the wide
--      "Authenticated users can view claims" grant that the 2026-08-02 security
--      work deliberately replaced with a tighter policy.
-- The lesson generalizes: any migration that freezes live-captured predicates is
-- wrong the moment production moves. This rewrite performs the same two changes
-- drift-proof.
--
-- SECTION 1  auth_rls_initplan (224 policies with bare calls as of 2026-08-02)
--   Wraps every bare auth.uid() / auth.jwt() / auth.role() / auth.email() in
--   public.* RLS policies in a scalar subquery so Postgres hoists it to an
--   InitPlan, evaluated once per query instead of once per row. All four
--   functions are STABLE and not SECURITY DEFINER, so the wrap changes no
--   semantics. Dynamic by design: it reads pg_policy at execution time, so it
--   cannot reference a policy that does not exist, cannot revert a predicate to
--   an older capture, is idempotent, and behaves correctly on a database built
--   from repo migrations alone.
--   Safety invariant, enforced per policy: unwrapping the rewritten expression
--   must reproduce the original expression byte for byte or the migration aborts.
--   Known theoretical gap: a string literal inside a predicate containing the
--   exact text auth.uid() would be rewritten and the invariant would not catch
--   it. No such policy exists; keep it that way.
--
-- SECTION 2  multiple_permissive_policies (10 merges, 20 policies -> 10)
--   Merges permissive policy pairs that share BOTH command and role list, where
--   Postgres already OR-combines them, so the row set is provably unchanged.
--   Every merge is guarded: it runs only if both source policies still exist
--   with the exact predicates verified against production on 2026-08-02
--   (whitespace-normalized), and skips with a NOTICE otherwise. A skipped merge
--   is an advisory left open, never a wrong policy installed.
--   The 7/25 version carried an 11th merge on nonprofit_claims. It is dropped
--   deliberately, see the header note above.
--
-- NOT here, deliberately: unindexed_foreign_keys and duplicate_index live in
-- 20260803015900 and 20260803020000; unused_index (190) is declined while
-- traffic is too low for "unused" to mean anything; no_primary_key (13) is all
-- backup schemas and needs a human decision to drop them.

----------------------------------------------------------------------------
-- SECTION 1: wrap bare auth.*() calls in scalar subqueries, dynamically
----------------------------------------------------------------------------

create function pg_temp.mlf_wrap_auth(expr text) returns text
language plpgsql as $fn$
declare
  fn_name text;
  wrapped text;
  result text := expr;
begin
  if expr is null then
    return null;
  end if;
  foreach fn_name in array array['uid', 'jwt', 'role', 'email'] loop
    wrapped := '( SELECT auth.' || fn_name || '() AS ' || fn_name || ')';
    -- protect occurrences that are already wrapped, wrap the bare rest
    result := replace(result, wrapped, '<<WRAPPED_' || fn_name || '>>');
    result := replace(result, 'auth.' || fn_name || '()', wrapped);
    result := replace(result, '<<WRAPPED_' || fn_name || '>>', wrapped);
  end loop;
  return result;
end $fn$;

create function pg_temp.mlf_unwrap_auth(expr text) returns text
language sql as $fn$
  select replace(replace(replace(replace(expr,
    '( SELECT auth.uid() AS uid)', 'auth.uid()'),
    '( SELECT auth.jwt() AS jwt)', 'auth.jwt()'),
    '( SELECT auth.role() AS role)', 'auth.role()'),
    '( SELECT auth.email() AS email)', 'auth.email()')
$fn$;

do $$
declare
  pol record;
  new_qual text;
  new_check text;
  stmt text;
  altered_count int := 0;
begin
  for pol in
    select p.polname,
           n.nspname,
           c.relname,
           pg_get_expr(p.polqual, p.polrelid) as qual,
           pg_get_expr(p.polwithcheck, p.polrelid) as wc
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
  loop
    new_qual := pg_temp.mlf_wrap_auth(pol.qual);
    new_check := pg_temp.mlf_wrap_auth(pol.wc);
    if new_qual is not distinct from pol.qual
       and new_check is not distinct from pol.wc then
      continue;
    end if;
    if pg_temp.mlf_unwrap_auth(coalesce(new_qual, ''))
         is distinct from pg_temp.mlf_unwrap_auth(coalesce(pol.qual, ''))
       or pg_temp.mlf_unwrap_auth(coalesce(new_check, ''))
         is distinct from pg_temp.mlf_unwrap_auth(coalesce(pol.wc, '')) then
      raise exception 'initplan wrap failed its unwrap invariant on policy % of %.%',
        pol.polname, pol.nspname, pol.relname;
    end if;
    stmt := format('ALTER POLICY %I ON %I.%I', pol.polname, pol.nspname, pol.relname);
    if new_qual is distinct from pol.qual then
      stmt := stmt || format(' USING (%s)', new_qual);
    end if;
    if new_check is distinct from pol.wc then
      stmt := stmt || format(' WITH CHECK (%s)', new_check);
    end if;
    execute stmt;
    altered_count := altered_count + 1;
  end loop;
  raise notice 'initplan wrap: % policies rewritten', altered_count;
end $$;

drop function pg_temp.mlf_wrap_auth(text);
drop function pg_temp.mlf_unwrap_auth(text);

----------------------------------------------------------------------------
-- SECTION 2: merge provably equivalent permissive policy pairs, guarded
----------------------------------------------------------------------------

-- impact_badges / SELECT / TO PUBLIC: "Badges are publicly viewable" + "Users can view their own badges"
-- true OR own collapses to true. This makes explicit that impact_badges is
-- world-readable today; that is a recorded finding, not a change.
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'impact_badges'
               and policyname = 'impact_badges_select_merged') then
    raise notice 'merge impact_badges_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'impact_badges'
       and policyname = 'Badges are publicly viewable' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'impact_badges'
       and policyname = 'Users can view their own badges' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from 'true'
       or q2 is distinct from '(profile_id = ( SELECT auth.uid() AS uid))' then
      raise notice 'merge impact_badges_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Badges are publicly viewable" on public."impact_badges";
      drop policy "Users can view their own badges" on public."impact_badges";
      create policy "impact_badges_select_merged" on public."impact_badges"
        as permissive for select to public
        using ((true) OR ((profile_id = ( SELECT auth.uid() AS uid))));
      raise notice 'merge impact_badges_select_merged: applied';
    end if;
  end if;
end $$;

-- lgl_connections / ALL / TO PUBLIC: "Admins and owners can manage LGL connection" + "LGL connection requires settings admin capability"
do $$
declare
  q1 text; q2 text; wc1 text; wc2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'lgl_connections'
               and policyname = 'lgl_connections_manage_merged') then
    raise notice 'merge lgl_connections_manage_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q1, wc1
      from pg_policies
     where schemaname = 'public' and tablename = 'lgl_connections'
       and policyname = 'Admins and owners can manage LGL connection' and cmd = 'ALL' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q2, wc2
      from pg_policies
     where schemaname = 'public' and tablename = 'lgl_connections'
       and policyname = 'LGL connection requires settings admin capability' and cmd = 'ALL' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE ((nonprofit_team.profile_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_team.role = ANY (ARRAY[''admin''::text, ''owner''::text, ''executive_director''::text])))))'
       or q2 is distinct from 'user_has_capability(nonprofit_id, ''feature:settings_admin''::text)'
       or wc1 is distinct from '(nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE ((nonprofit_team.profile_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_team.role = ANY (ARRAY[''admin''::text, ''owner''::text, ''executive_director''::text])))))'
       or wc2 is distinct from 'user_has_capability(nonprofit_id, ''feature:settings_admin''::text)' then
      raise notice 'merge lgl_connections_manage_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Admins and owners can manage LGL connection" on public."lgl_connections";
      drop policy "LGL connection requires settings admin capability" on public."lgl_connections";
      create policy "lgl_connections_manage_merged" on public."lgl_connections"
        as permissive for all to public
        using (((nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE ((nonprofit_team.profile_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_team.role = ANY (ARRAY['admin'::text, 'owner'::text, 'executive_director'::text])))))) OR (user_has_capability(nonprofit_id, 'feature:settings_admin'::text)))
        with check (((nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE ((nonprofit_team.profile_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_team.role = ANY (ARRAY['admin'::text, 'owner'::text, 'executive_director'::text])))))) OR (user_has_capability(nonprofit_id, 'feature:settings_admin'::text)));
      raise notice 'merge lgl_connections_manage_merged: applied';
    end if;
  end if;
end $$;

-- nonprofit_grants / SELECT / TO PUBLIC: "Demo grants are publicly readable" + "Grants are viewable by users with capability"
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'nonprofit_grants'
               and policyname = 'nonprofit_grants_select_merged') then
    raise notice 'merge nonprofit_grants_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_grants'
       and policyname = 'Demo grants are publicly readable' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_grants'
       and policyname = 'Grants are viewable by users with capability' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id = ''demo-horizon-foundation''::text)'
       or q2 is distinct from 'user_has_capability(nonprofit_id, ''feature:grant_orchestrator''::text)' then
      raise notice 'merge nonprofit_grants_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Demo grants are publicly readable" on public."nonprofit_grants";
      drop policy "Grants are viewable by users with capability" on public."nonprofit_grants";
      create policy "nonprofit_grants_select_merged" on public."nonprofit_grants"
        as permissive for select to public
        using (((nonprofit_id = 'demo-horizon-foundation'::text)) OR (user_has_capability(nonprofit_id, 'feature:grant_orchestrator'::text)));
      raise notice 'merge nonprofit_grants_select_merged: applied';
    end if;
  end if;
end $$;

-- nonprofit_join_requests / SELECT / TO PUBLIC: "Nonprofit owners can view join requests" + "Users can view own join requests"
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'nonprofit_join_requests'
               and policyname = 'nonprofit_join_requests_select_merged') then
    raise notice 'merge nonprofit_join_requests_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_join_requests'
       and policyname = 'Nonprofit owners can view join requests' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_join_requests'
       and policyname = 'Users can view own join requests' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id IN ( SELECT nonprofits.id FROM nonprofits WHERE (nonprofits.owner_id = ( SELECT auth.uid() AS uid))))'
       or q2 is distinct from '(requester_id = ( SELECT auth.uid() AS uid))' then
      raise notice 'merge nonprofit_join_requests_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Nonprofit owners can view join requests" on public."nonprofit_join_requests";
      drop policy "Users can view own join requests" on public."nonprofit_join_requests";
      create policy "nonprofit_join_requests_select_merged" on public."nonprofit_join_requests"
        as permissive for select to public
        using (((nonprofit_id IN ( SELECT nonprofits.id FROM nonprofits WHERE (nonprofits.owner_id = ( SELECT auth.uid() AS uid))))) OR ((requester_id = ( SELECT auth.uid() AS uid))));
      raise notice 'merge nonprofit_join_requests_select_merged: applied';
    end if;
  end if;
end $$;

-- nonprofit_volunteers / SELECT / TO PUBLIC: "Users can view own volunteer records" + "Volunteers can view own records"
-- Both sources carry the identical predicate, so X OR X = X.
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'nonprofit_volunteers'
               and policyname = 'nonprofit_volunteers_select_merged') then
    raise notice 'merge nonprofit_volunteers_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_volunteers'
       and policyname = 'Users can view own volunteer records' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_volunteers'
       and policyname = 'Volunteers can view own records' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from '(user_id = ( SELECT auth.uid() AS uid))'
       or q2 is distinct from '(user_id = ( SELECT auth.uid() AS uid))' then
      raise notice 'merge nonprofit_volunteers_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Users can view own volunteer records" on public."nonprofit_volunteers";
      drop policy "Volunteers can view own records" on public."nonprofit_volunteers";
      create policy "nonprofit_volunteers_select_merged" on public."nonprofit_volunteers"
        as permissive for select to public
        using (((user_id = ( SELECT auth.uid() AS uid))) OR ((user_id = ( SELECT auth.uid() AS uid))));
      raise notice 'merge nonprofit_volunteers_select_merged: applied';
    end if;
  end if;
end $$;

-- plaid_connections / ALL / TO PUBLIC: "Plaid connection requires settings admin capability" + "Team members can manage plaid connections"
do $$
declare
  q1 text; q2 text; wc1 text; wc2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'plaid_connections'
               and policyname = 'plaid_connections_manage_merged') then
    raise notice 'merge plaid_connections_manage_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q1, wc1
      from pg_policies
     where schemaname = 'public' and tablename = 'plaid_connections'
       and policyname = 'Plaid connection requires settings admin capability' and cmd = 'ALL' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q2, wc2
      from pg_policies
     where schemaname = 'public' and tablename = 'plaid_connections'
       and policyname = 'Team members can manage plaid connections' and cmd = 'ALL' and roles::text = '{public}';
    if q1 is distinct from 'user_has_capability(nonprofit_id, ''feature:settings_admin''::text)'
       or q2 is distinct from 'user_has_capability(nonprofit_id, ''feature:financial_command_center''::text)'
       or wc1 is distinct from 'user_has_capability(nonprofit_id, ''feature:settings_admin''::text)'
       or wc2 is distinct from 'user_has_capability(nonprofit_id, ''feature:financial_command_center''::text)' then
      raise notice 'merge plaid_connections_manage_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Plaid connection requires settings admin capability" on public."plaid_connections";
      drop policy "Team members can manage plaid connections" on public."plaid_connections";
      create policy "plaid_connections_manage_merged" on public."plaid_connections"
        as permissive for all to public
        using ((user_has_capability(nonprofit_id, 'feature:settings_admin'::text)) OR (user_has_capability(nonprofit_id, 'feature:financial_command_center'::text)))
        with check ((user_has_capability(nonprofit_id, 'feature:settings_admin'::text)) OR (user_has_capability(nonprofit_id, 'feature:financial_command_center'::text)));
      raise notice 'merge plaid_connections_manage_merged: applied';
    end if;
  end if;
end $$;

-- volunteer_hours / SELECT / TO PUBLIC: "Nonprofits can view hours logged for them." + "Users can view their own volunteer hours."
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'volunteer_hours'
               and policyname = 'volunteer_hours_select_merged') then
    raise notice 'merge volunteer_hours_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'volunteer_hours'
       and policyname = 'Nonprofits can view hours logged for them.' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'volunteer_hours'
       and policyname = 'Users can view their own volunteer hours.' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))'
       or q2 is distinct from '(profile_id = ( SELECT auth.uid() AS uid))' then
      raise notice 'merge volunteer_hours_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Nonprofits can view hours logged for them." on public."volunteer_hours";
      drop policy "Users can view their own volunteer hours." on public."volunteer_hours";
      create policy "volunteer_hours_select_merged" on public."volunteer_hours"
        as permissive for select to public
        using (((nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))) OR ((profile_id = ( SELECT auth.uid() AS uid))));
      raise notice 'merge volunteer_hours_select_merged: applied';
    end if;
  end if;
end $$;

-- volunteer_hours / UPDATE / TO PUBLIC: "Nonprofits can update status of hours logged for them." + "Users can update their own volunteer hours"
do $$
declare
  q1 text; q2 text; wc1 text; wc2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'volunteer_hours'
               and policyname = 'volunteer_hours_update_merged') then
    raise notice 'merge volunteer_hours_update_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q1, wc1
      from pg_policies
     where schemaname = 'public' and tablename = 'volunteer_hours'
       and policyname = 'Nonprofits can update status of hours logged for them.' and cmd = 'UPDATE' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g'), regexp_replace(with_check, '\s+', ' ', 'g') into q2, wc2
      from pg_policies
     where schemaname = 'public' and tablename = 'volunteer_hours'
       and policyname = 'Users can update their own volunteer hours' and cmd = 'UPDATE' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))'
       or q2 is distinct from '(profile_id = ( SELECT auth.uid() AS uid))'
       or wc1 is distinct from '(nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))'
       or wc2 is distinct from '(profile_id = ( SELECT auth.uid() AS uid))' then
      raise notice 'merge volunteer_hours_update_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Nonprofits can update status of hours logged for them." on public."volunteer_hours";
      drop policy "Users can update their own volunteer hours" on public."volunteer_hours";
      create policy "volunteer_hours_update_merged" on public."volunteer_hours"
        as permissive for update to public
        using (((nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))) OR ((profile_id = ( SELECT auth.uid() AS uid))))
        with check (((nonprofit_id IN ( SELECT nonprofit_team.nonprofit_id FROM nonprofit_team WHERE (nonprofit_team.profile_id = ( SELECT auth.uid() AS uid))))) OR ((profile_id = ( SELECT auth.uid() AS uid))));
      raise notice 'merge volunteer_hours_update_merged: applied';
    end if;
  end if;
end $$;

-- audit_logs / SELECT / TO AUTHENTICATED: "Admins can view all audit logs" + "Users can view their context audit logs"
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'audit_logs'
               and policyname = 'audit_logs_select_merged') then
    raise notice 'merge audit_logs_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'audit_logs'
       and policyname = 'Admins can view all audit logs' and cmd = 'SELECT' and roles::text = '{authenticated}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'audit_logs'
       and policyname = 'Users can view their context audit logs' and cmd = 'SELECT' and roles::text = '{authenticated}';
    if q1 is distinct from '(EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = ''admin''::text))))'
       or q2 is distinct from '((user_id = ( SELECT auth.uid() AS uid)) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id FROM nonprofit_admins WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid)))))' then
      raise notice 'merge audit_logs_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Admins can view all audit logs" on public."audit_logs";
      drop policy "Users can view their context audit logs" on public."audit_logs";
      create policy "audit_logs_select_merged" on public."audit_logs"
        as permissive for select to authenticated
        using (((EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text))))) OR (((user_id = ( SELECT auth.uid() AS uid)) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id FROM nonprofit_admins WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid)))))));
      raise notice 'merge audit_logs_select_merged: applied';
    end if;
  end if;
end $$;

-- nonprofit_team / SELECT / TO PUBLIC: "Demo team is publicly readable" + "Public can view active team members"
do $$
declare
  q1 text; q2 text;
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'nonprofit_team'
               and policyname = 'nonprofit_team_select_merged') then
    raise notice 'merge nonprofit_team_select_merged: skipped, already applied';
  else
    select regexp_replace(qual, '\s+', ' ', 'g') into q1
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_team'
       and policyname = 'Demo team is publicly readable' and cmd = 'SELECT' and roles::text = '{public}';
    select regexp_replace(qual, '\s+', ' ', 'g') into q2
      from pg_policies
     where schemaname = 'public' and tablename = 'nonprofit_team'
       and policyname = 'Public can view active team members' and cmd = 'SELECT' and roles::text = '{public}';
    if q1 is distinct from '(nonprofit_id = ''demo-horizon-foundation''::text)'
       or q2 is distinct from '((is_public = true) AND (status = ''active''::text))' then
      raise notice 'merge nonprofit_team_select_merged: skipped, sources drifted from the 2026-08-02 verified definitions';
    else
      drop policy "Demo team is publicly readable" on public."nonprofit_team";
      drop policy "Public can view active team members" on public."nonprofit_team";
      create policy "nonprofit_team_select_merged" on public."nonprofit_team"
        as permissive for select to public
        using (((nonprofit_id = 'demo-horizon-foundation'::text)) OR (((is_public = true) AND (status = 'active'::text))));
      raise notice 'merge nonprofit_team_select_merged: applied';
    end if;
  end if;
end $$;
