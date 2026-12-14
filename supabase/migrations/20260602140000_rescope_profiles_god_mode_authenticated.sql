-- 20260602140000_rescope_profiles_god_mode_authenticated.sql
-- FUNCTIONAL + SECURITY FIX. Completes the anon public-read rescope started in
-- 20260601150000. That migration rescoped the {public} admin/capability policies on
-- nonprofits, nonprofit_programs, and nonprofit_media_center to authenticated, but the
-- identical pattern on public.profiles was missed: "Admins have god-mode on profiles" is a
-- {public} FOR ALL policy whose USING clause calls is_admin(). After 20260527140000 revoked
-- anon EXECUTE on is_admin(), any anon SELECT on profiles raises 42501 (permission denied for
-- function is_admin), because Postgres evaluates every permissive policy applicable to the
-- caller and the poisoned {public} policy is evaluated for anon even though it is an admin
-- policy.
--
-- profiles has NO public SELECT policy (all legitimate reads are authenticated: own profile,
-- teammate, platform-admin). Scoping the admin god-mode policy to authenticated removes the
-- poison without removing any intended anon access: anon simply gets zero rows instead of an
-- error. This does NOT make profiles publicly readable. If logged-out leadership names are ever
-- required, that is a separate, deliberate public-policy decision and not part of this fix.
--
-- ESCALATE-class: RLS on a PII table (profiles holds email / phone / date_of_birth /
-- stripe_customer_id). Apply as part of the same gated deploy as 20260601150000. Test signed-out
-- after applying: load a public nonprofit profile and confirm no "permission denied for function
-- is_admin" appears in logs.

drop policy if exists "Admins have god-mode on profiles" on public.profiles;
create policy "Admins have god-mode on profiles"
on public.profiles
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
