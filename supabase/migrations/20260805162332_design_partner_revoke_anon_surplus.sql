-- 20260805162332_design_partner_revoke_anon_surplus.sql
--
-- Allocated by: npm run migrations:new -- design_partner_revoke_anon_surplus
--
-- Takes SELECT, UPDATE, DELETE and TRUNCATE away from anon on
-- design_partner_applications, leaving INSERT, which is the only verb the public
-- form needs.
--
-- Why this exists, and it is a correction rather than a new idea. The create
-- migration granted only INSERT to anon, and this cell's attestation then
-- claimed "anon holds no SELECT grant". That claim was never probed, and it is
-- FALSE. Introspected on prod 2026-08-05 after the table went live:
--
--   has_table_privilege('anon','public.design_partner_applications','SELECT') = true
--   has_table_privilege('anon','public.design_partner_applications','DELETE') = true
--
-- Those privileges come from the project's default grants on schema public, not
-- from the create migration. Writing `grant insert` does not subtract anything.
--
-- Applicant rows are NOT readable or deletable by anon today, because RLS is on
-- and there is no SELECT or DELETE policy for that role, so live behaviour is
-- correct. This migration makes the grant layer agree with the policy layer
-- rather than leaning entirely on it: as things stand a future
-- `create policy ... for select to anon` on this table would silently expose
-- every applicant's contact details, and after this it would also have to get
-- past a missing grant. Defense in depth on a table of names, emails, titles
-- and employers.
--
-- Separate from 20260805161502 on purpose: that migration adds a column, this
-- one changes privileges. Unrelated DDL does not share a migration
-- (.claude/rules/supabase.md).
--
-- Tightening only. It removes capability nothing uses, adds none, and touches no
-- rows.

revoke all on public.design_partner_applications from anon;
grant insert on public.design_partner_applications to anon;

-- authenticated keeps SELECT and UPDATE. Both are gated by public.is_admin() in
-- the policies, and revoking them here would break admin triage.
grant select, update, insert on public.design_partner_applications to authenticated;
