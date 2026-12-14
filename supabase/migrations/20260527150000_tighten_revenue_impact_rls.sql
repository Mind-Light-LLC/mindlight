-- 20260527150000_tighten_revenue_impact_rls.sql
-- Replace three permissive RLS policies flagged by the Supabase advisor on 2026-05-27
-- (0024_permissive_rls_policy) on public.event_revenue, public.donation_impact_tracking,
-- and public.impact_badges. Scope writes to org members or self (donor side). Add
-- explicit service_role policies so the bypass is documented at the DB layer.
--
-- Source-of-truth design lives in .claude/plans/2026-05-27-revenue-rls-tighten/spec.md
-- and the matching docs/security/RLS_CHECKLIST.md "Revenue and impact tables" subsection.
--
-- Idempotency: each policy is dropped with `drop policy if exists` before recreation,
-- and the whole migration is wrapped in begin/commit so a partial failure aborts cleanly.

begin;

-- ============================================================
-- public.event_revenue
-- ============================================================

-- Drop the permissive UPDATE policy (was WITH CHECK only, no USING, so visibility
-- defaulted to true and any authenticated user could target any row).
drop policy if exists "event_revenue_update" on public.event_revenue;

-- Recreate: only owners and admins (NOT members) of the owning nonprofit can update.
-- Both USING and WITH CHECK are scoped so the user cannot target a row outside their
-- org and cannot change nonprofit_id to one outside their org.
create policy "event_revenue_update" on public.event_revenue
  for update
  to authenticated
  using (
    nonprofit_id in (
      select na.nonprofit_id
      from public.nonprofit_admins na
      where na.user_id = auth.uid()
        and na.status = 'active'
        and na.role in ('owner', 'admin')
    )
  )
  with check (
    nonprofit_id in (
      select na.nonprofit_id
      from public.nonprofit_admins na
      where na.user_id = auth.uid()
        and na.status = 'active'
        and na.role in ('owner', 'admin')
    )
  );

-- Explicit service_role policy so Edge functions and server jobs document intent
-- rather than relying on implicit superuser bypass.
drop policy if exists "event_revenue_service_role" on public.event_revenue;
create policy "event_revenue_service_role" on public.event_revenue
  for all
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- public.donation_impact_tracking
-- ============================================================

-- Drop the permissive INSERT policy (was WITH CHECK (true), so any authenticated
-- user could insert tracking rows against any donation).
drop policy if exists "System can insert tracking" on public.donation_impact_tracking;

-- Recreate: only nonprofit_team members of the owning nonprofit, or the nonprofit
-- owner via nonprofits.owner_id, can insert tracking rows. Donors do not directly
-- insert tracking rows; org staff or service-role do.
create policy "donation_impact_tracking_insert" on public.donation_impact_tracking
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = donation_impact_tracking.nonprofit_id
        and nt.profile_id = auth.uid()
        and nt.status = 'active'
    )
    or exists (
      select 1 from public.nonprofits n
      where n.id = donation_impact_tracking.nonprofit_id
        and n.owner_id = auth.uid()
    )
  );

-- Explicit service_role policy.
drop policy if exists "donation_impact_tracking_service_role" on public.donation_impact_tracking;
create policy "donation_impact_tracking_service_role" on public.donation_impact_tracking
  for all
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- public.impact_badges
-- ============================================================

-- Drop the permissive INSERT policy (was WITH CHECK (true), so any authenticated
-- user could insert badges for any donor).
drop policy if exists "System can manage badges" on public.impact_badges;

-- Recreate: only the donor themself can insert their own badge row.
create policy "impact_badges_insert" on public.impact_badges
  for insert
  to authenticated
  with check (profile_id = auth.uid());

-- Explicit service_role policy.
drop policy if exists "impact_badges_service_role" on public.impact_badges;
create policy "impact_badges_service_role" on public.impact_badges
  for all
  to service_role
  using (true)
  with check (true);

commit;

-- Post-migration:
--   1. npm run types:supabase (no-op for policy-only changes, but mandated by the gate)
--   2. npm run migrations:verify
--   3. npm run migrations:drift (requires `supabase link` + `supabase login`)
--   4. Re-run Supabase advisor 0024_permissive_rls_policy to confirm zero findings
--      on event_revenue, donation_impact_tracking, and impact_badges.
