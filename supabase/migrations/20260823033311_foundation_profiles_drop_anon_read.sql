-- foundation_profiles: stop returning every row to anonymous callers.
--
-- FOUND BY nightwatch NW-DATA-05 on 2026-08-22, then verified by hand with
-- `npm run rls:truth -- public.foundation_profiles`.
--
-- WHAT IS ACTUALLY THERE, and it is not what the policy name suggests:
--
--   foundation_profiles_select_norm   SELECT, permissive, roles authenticated+anon
--     USING ((EXISTS (admin check)) OR true)
--     comment: normalized 2026-08-03, OR of:
--              "Admins can manage foundation profiles" | "Anyone can view foundation profiles"
--
-- The `OR true` is NOT normalizer damage. It faithfully preserves a real second
-- policy, "Anyone can view foundation profiles", that someone wrote deliberately.
-- So this migration is not repairing a merge accident; it is revisiting a product
-- decision, and it should be read that way.
--
-- WHY ANON NO LONGER NEEDS IT. Introspected before writing, per the composition
-- rule in .claude/rules/security-truth.md: naming a layer means verifying it.
-- Every reader of this table is authenticated or higher.
--   src/api/domains/grants/grantsApi.ts  queryFoundations  -> grants workspace, signed in
--   supabase/functions/grant-990pf-backfill                -> service_role
--   Phil v3 mission_seed skill                             -> service_role, Edge
-- Nothing on a public surface reads foundation profiles. There is no logged-out
-- grant discovery.
--
-- WHAT IS EXPOSED TODAY. Nine rows. Six are ProPublica 990-PF records carrying no
-- contact detail at all. The three that DO carry contact_email, phone and address
-- are `data_source = 'dev_seed'`, which is a separate finding: dev seed rows are
-- live in production. They are not deleted here, because deleting production rows
-- is destructive and belongs to a human. See the companion note in the nightwatch
-- report for 2026-08-23.
--
-- So the live blast radius is small. The reason to fix it anyway is that it is a
-- loaded gun: the moment a real 990-PF ingest lands grantmaker contact details,
-- they are world readable with no further change and no alarm.
--
-- WHAT THIS DELIBERATELY KEEPS. Signed-in users of ANY role keep full read. Grant
-- discovery is the product feature this table exists for, and narrowing SELECT to
-- the admin predicate alone would break it for every normal user. The change here
-- is exactly one thing: which ROLE may read, not which rows.

begin;

-- 1. SELECT: authenticated only, and unconditional for them.
--
-- Dropped and recreated rather than altered, because the existing predicate is an
-- OR that admits everything; narrowing it in place would leave the `_norm` copy's
-- open branch OR-ed back in. That is exactly why migration 20260803044500 is
-- applied and inert, and why .claude/rules/security-truth.md says to run
-- `rls:truth` before touching a normalized table.
drop policy if exists "foundation_profiles_select_norm" on public.foundation_profiles;
drop policy if exists "Anyone can view foundation profiles" on public.foundation_profiles;

create policy "foundation_profiles_select_authenticated"
  on public.foundation_profiles
  for select
  to authenticated
  using (true);

comment on policy "foundation_profiles_select_authenticated" on public.foundation_profiles is
  'Any signed-in user may read foundation (990-PF) profiles; this is the grant discovery corpus. Anonymous read was removed 2026-08-23: no public surface reads this table, and the 990-PF ingest can carry grantmaker contact details.';

-- 2. The write policies stay admin-only, but the GRANTS underneath them do not
-- need to exist at all for anon.
--
-- A grant sits UNDER row level security, so it is the more fundamental of the two
-- gates, and this project creates tables with anon already granted. Revoking is
-- safe here and provably so: every writer is service_role, which holds its own
-- grants and bypasses RLS entirely.
revoke insert, update, delete on public.foundation_profiles from anon;
revoke select on public.foundation_profiles from anon;

commit;

-- VERIFY AFTER APPLYING (expect: f, f, t):
--   select has_table_privilege('anon','public.foundation_profiles','SELECT');
--   select has_column_privilege('anon','public.foundation_profiles','contact_email','SELECT');
--   select has_table_privilege('authenticated','public.foundation_profiles','SELECT');
--
-- And re-run the probe that found it:
--   npm run nightwatch:data
