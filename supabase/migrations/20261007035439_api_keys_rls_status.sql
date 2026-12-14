-- 20261007035439_api_keys_rls_status.sql
--
-- Allocated by: npm run migrations:new -- api_keys_rls_status
--
-- THE FINDING (read live on prod 2026-10-06, read-only, pg_policy verbatim).
-- "Team can view Phil API keys" is FOR SELECT TO public with
--   nonprofit_id IN (SELECT nonprofit_team.nonprofit_id FROM nonprofit_team
--                     WHERE nonprofit_team.profile_id = (SELECT auth.uid()))
-- No status test and no role test. Any nonprofit_team row for the caller,
-- pending or inactive included, admits every key row of that organization,
-- and authenticated holds SELECT on every column, key_hash (the SHA-256 of the
-- bearer key) and scopes included. nonprofit_team_status_check permits
-- pending, active and inactive.
--
-- Not exploitable by today's data: the table holds 0 rows, all 35 pending
-- team rows carry profile_id NULL, and no row is inactive. Reachable the first
-- time an organization mints a key and later deactivates a member.
--
-- WHO NEEDS A BROWSER READ. Nobody today. Settings lists keys through phil-ops
-- listPhilApiKeys, which reads with the service role after
-- requireOperatorAccess (an ACTIVE nonprofit_team row and an operator role of
-- approver or higher). Minting needs approver for context:read and admin for
-- any mcp: scope. No code under src/, api/ or packages/ names this table. So
-- this policy is defense in depth for a direct PostgREST read, and it is set to
-- the strictest floor the server applies to keys: an ACTIVE member whose
-- effective operator role is admin or owner.
--
-- "Effective operator role" mirrors getEffectiveOperatorRole in
-- supabase/functions/_shared/philEnterprise/membership.ts: operator_role when
-- set (nonprofit_team_operator_role_check holds it to viewer, operator,
-- approver, admin, owner), otherwise the legacy role mapped owner or founder
-- to owner, admin or executive_director to admin, anything else below admin.
-- Keying on the legacy role alone would keep a read for a member whose
-- operator_role was lowered to operator, which the server already denies.
--
-- The predicate carries its own status = 'active' test instead of relying on
-- nonprofit_team's SELECT policy to hide a non-active row (the composition rule
-- in .claude/rules/security-truth.md). TO authenticated replaces TO public.
--
-- ALSO. anon still holds MAINTAIN on the table (relacl anon=m/postgres):
-- 20260813021936 revoked every other verb from anon but not that one. REVOKE
-- ALL clears it. anon has no policy here, so this removes a grant, not a read.
--
-- NOT CHANGED, on purpose. "Admins can insert Phil API keys" and "Admins can
-- update Phil API keys" also lack a status test, but authenticated holds no
-- INSERT or UPDATE grant (20260813021936, confirmed in relacl), so both are
-- inert today. Tightening them is a separate cell. No row, column, function or
-- edge path is touched.
--
-- No _norm copy of any policy exists on this table (read live), so recreating
-- this name is not the no-op the 2026-08-03 normalizer made of others. The
-- assertion at the end refuses the apply if a second browser SELECT or ALL
-- policy would OR a wider read back in.
--
-- Additive tightening. Test: supabase/tests/apiKeysRlsStatus.test.sql.

begin;

drop policy if exists "Team can view Phil API keys" on public.nonprofit_phil_api_keys;

create policy "Team can view Phil API keys" on public.nonprofit_phil_api_keys
  as permissive for select to authenticated
  using (
    nonprofit_id in (
      select nt.nonprofit_id
      from public.nonprofit_team nt
      where nt.profile_id = (select auth.uid())
        and nt.status = 'active'
        and coalesce(
          nt.operator_role,
          case lower(btrim(coalesce(nt.role, '')))
            when 'owner' then 'owner'
            when 'founder' then 'owner'
            when 'admin' then 'admin'
            when 'executive_director' then 'admin'
            else 'operator'
          end
        ) in ('owner', 'admin')
    )
  );

comment on policy "Team can view Phil API keys" on public.nonprofit_phil_api_keys is
  'Browser read of key metadata: ACTIVE nonprofit_team member whose effective operator role '
  'is admin or owner (operator_role, else legacy role). The name predates the narrowing. '
  'Settings reads through phil-ops with the service role. 20261007035439.';

revoke all on public.nonprofit_phil_api_keys from anon;

-- Fail closed: the apply aborts unless the table ends in the state this file claims.
do $$
declare
  read_policies integer;
begin
  select count(*) into read_policies
  from pg_policy p
  where p.polrelid = 'public.nonprofit_phil_api_keys'::regclass
    and p.polcmd in ('r', '*');
  if read_policies <> 1 then
    raise exception 'nonprofit_phil_api_keys: expected exactly one SELECT or ALL policy, found %',
      read_policies;
  end if;

  if not exists (
    select 1
    from pg_policy p
    where p.polrelid = 'public.nonprofit_phil_api_keys'::regclass
      and p.polname = 'Team can view Phil API keys'
      and p.polcmd = 'r'
      and p.polroles::regrole[]::text[] = array['authenticated']
      and pg_get_expr(p.polqual, p.polrelid) like '%status = ''active''::text%'
  ) then
    raise exception 'nonprofit_phil_api_keys: the read policy is not the active-only authenticated policy';
  end if;

  if exists (
    select 1
    from pg_class c, aclexplode(c.relacl) a
    where c.oid = 'public.nonprofit_phil_api_keys'::regclass
      and a.grantee = 'anon'::regrole
  ) then
    raise exception 'nonprofit_phil_api_keys: anon still holds a privilege';
  end if;
end $$;

commit;
