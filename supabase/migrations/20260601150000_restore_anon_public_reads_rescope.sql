-- 20260601150000_restore_anon_public_reads_rescope.sql
-- FUNCTIONAL + SECURITY FIX (C1). After migration 20260527140000 revoked EXECUTE on
-- is_admin()/user_has_capability() from anon, public-facing tables still had {public}-role
-- policies whose USING clauses call those functions. A signed-out donor therefore gets
-- 42501 permission-denied (HTTP 403) when reading the directory and nonprofit profiles, which
-- breaks the donor loop at "open a nonprofit". Rescope the function-calling policies to
-- `authenticated` so anon never evaluates them. Genuinely public reads (USING(true),
-- status='active', is_public) stay available to anon.
--
-- Test signed-out after applying: load the map, open a nonprofit profile, open a giving page;
-- confirm no "permission denied for function" in logs. Test locally first (no staging project).

-- nonprofits: the god-mode admin policy is {public} and calls is_admin().
drop policy if exists "Admins have full control" on public.nonprofits;
create policy "Admins have full control"
on public.nonprofits
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
-- ("Anyone can view nonprofits" and "Public profiles are viewable by everyone." remain {public}
--  USING(true), so anon directory/profile reads continue to work.)

-- nonprofit_programs: capability policies are {public} and call user_has_capability().
drop policy if exists "Programs are readable by org members with CRM capability" on public.nonprofit_programs;
create policy "Programs are readable by org members with CRM capability"
on public.nonprofit_programs
for select
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

drop policy if exists "Programs are updatable by users with capability" on public.nonprofit_programs;
create policy "Programs are updatable by users with capability"
on public.nonprofit_programs
for update
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

drop policy if exists "Programs are deletable by users with capability" on public.nonprofit_programs;
create policy "Programs are deletable by users with capability"
on public.nonprofit_programs
for delete
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));
-- (The {public} "Programs are publicly readable when active" SELECT policy stays for anon.)

-- nonprofit_media_center: one {public} SELECT policy ORs is_public with the capability
-- function, so anon hits the function even for public rows. Split it so anon only evaluates
-- the is_public branch.
-- VERIFY the exact existing policy name before applying (it is stored truncated at 63 chars).
drop policy if exists "Media center is readable by public if is_public, or by users wi" on public.nonprofit_media_center;
create policy "Media center public rows are readable by anyone"
on public.nonprofit_media_center
for select
to anon, authenticated
using (is_public = true);
create policy "Media center is readable by org members with capability"
on public.nonprofit_media_center
for select
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:video_portal'));

drop policy if exists "Media center is updatable by users with capability" on public.nonprofit_media_center;
create policy "Media center is updatable by users with capability"
on public.nonprofit_media_center
for update
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:video_portal'));

drop policy if exists "Media center is deletable by users with capability" on public.nonprofit_media_center;
create policy "Media center is deletable by users with capability"
on public.nonprofit_media_center
for delete
to authenticated
using (public.user_has_capability(nonprofit_id, 'feature:video_portal'));
