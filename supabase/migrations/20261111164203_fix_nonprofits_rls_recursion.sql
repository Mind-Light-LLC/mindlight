-- 20261111164203_fix_nonprofits_rls_recursion.sql
--
-- Allocated by: npm run migrations:new -- fix_nonprofits_rls_recursion
--
-- Fixes infinite RLS recursion introduced by 20261110192503_nonprofit_read_scope.sql.
-- That migration placed direct EXISTS subqueries against public.nonprofit_team and
-- public.nonprofit_admins inside nonprofits_select_authenticated_norm on
-- public.nonprofits, while nonprofit_team_select_authenticated on
-- public.nonprofit_team queries public.nonprofits (n.owner_id = auth.uid()),
-- causing every authenticated SELECT on public.nonprofits to fail with:
--   ERROR: infinite recursion detected in policy for relation "nonprofits"
--
-- This migration introduces _internal.has_active_nonprofit_seat(text), a strict
-- status = 'active' SECURITY DEFINER helper with search_path = '' and zero
-- public/anon grants, preserving the exact active-member/owner/platform-admin
-- read scope of 20261110192503_nonprofit_read_scope.sql without RLS recursion.

create or replace function _internal.has_active_nonprofit_seat(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.nonprofit_team t
    where t.nonprofit_id = p_nonprofit_id
      and t.profile_id = auth.uid()
      and t.status = 'active'
  )
  or exists (
    select 1
    from public.nonprofit_admins a
    where a.nonprofit_id = p_nonprofit_id
      and a.user_id = auth.uid()
      and a.status = 'active'
  );
$$;

revoke all on function _internal.has_active_nonprofit_seat(text) from public, anon, authenticated, service_role;
grant execute on function _internal.has_active_nonprofit_seat(text) to authenticated, service_role;

drop policy if exists nonprofits_select_authenticated_norm on public.nonprofits;
create policy nonprofits_select_authenticated_norm on public.nonprofits
  as permissive for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select _internal.is_platform_admin())
    or _internal.has_active_nonprofit_seat(nonprofits.id)
  );

comment on policy nonprofits_select_authenticated_norm on public.nonprofits is
  'Signed-in callers read an organization only when they own it, hold an active '
  'team or admin seat (_internal.has_active_nonprofit_seat), or are a platform '
  'admin. Public directory reads use nonprofits_public.';
