-- 20260601130000_scope_nonprofit_team_reads.sql
-- SECURITY FIX (F1). nonprofit_team had a SELECT policy `USING (true)` for every authenticated
-- user, exposing all staff PII (phone, bio, linkedin_url, alert_preferences) and the `salary`
-- column across EVERY org to any signed-in account. Replace with org-membership-scoped read
-- using the existing SECURITY DEFINER helper can_access_nonprofit_id (which avoids RLS recursion
-- because it does not re-trigger nonprofit_team RLS).
--
-- Preserved: the public active-members policy, the test-nonprofit and demo carve-outs, and all
-- write/management policies.
--
-- FOLLOW-UP: within-org salary visibility is still broad (any active member sees it). Consider a
-- column-restricted view or a role gate for salary in a later change.

drop policy if exists "Authenticated users can view all team members" on public.nonprofit_team;

create policy "Members can view their org team"
on public.nonprofit_team
for select
to authenticated
using (public.can_access_nonprofit_id(nonprofit_id));
