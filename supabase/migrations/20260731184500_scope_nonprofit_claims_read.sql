-- 20260731184500_scope_nonprofit_claims_read.sql
-- SECURITY (HIGH): stop every signed-in user reading every organization's
-- claim PII on public.nonprofit_claims.
--
-- PROPOSED. NOT APPLIED. Human-gated (RLS on a PII table, ESCALATE-class).
-- APPLIED TO PRODUCTION. The line above was true when written and is kept for
-- history. Confirmed 2026-08-03 by ledger (version 20260731184500) and BY
-- OBJECT, which is the stronger proof:
--   * pg_policy on public.nonprofit_claims no longer carries "Authenticated
--     users can view claims". Only the drop below removes it.
--   * "Claim participants and platform admins can view claims" is present,
--     polcmd 'r' TO authenticated, carrying the exact three-branch qual created
--     below: auth.email() = claimant_email OR
--     _internal.is_member_of_tenant(nonprofit_id) OR
--     _internal.is_platform_admin().
--   * the sibling "Users can view their own claims" is still there, kept as
--     this migration intended rather than dropped alongside the loose one.
-- 2026-08-03 is the confirmation date. The ledger has no applied-at column, so
-- the date this was actually applied is not recoverable from it.
--
-- The hole. The live SELECT policy is:
--
--   "Authenticated users can view claims"  FOR SELECT  TO public
--     USING (auth.role() = 'authenticated')
--
-- The predicate tests the caller's ROLE, not their relationship to the row.
-- Every authenticated user therefore reads every claim ever filed, across all
-- tenants: claimant_email, claimant_name, claimant_phone, claimant_role, ein,
-- ein_verification_data (the raw IRS/registry payload), review_notes and
-- rejection_reason (internal reviewer prose about a named person), plus
-- meta_signals. One free self-serve signup is the entire cost of entry.
--
-- Why there was no previous fix to miss: this policy has never been narrowed.
-- The sibling "Users can view their own claims" (auth.email() = claimant_email)
-- is correct and is the shape the whole table should have had. It is KEPT.
-- The broad policy sat beside it and, because RLS policies are OR-ed, made the
-- correct one irrelevant. That is the general lesson here: adding a tight
-- policy next to a loose one changes nothing. The loose one has to go.
--
-- The replacement grants read to exactly three parties:
--   * the claimant themselves          (auth.email() = claimant_email)
--   * an active member of the claimed organization
--   * a platform admin                 (the review queue)
--
-- On _internal.is_platform_admin() vs public.is_platform_admin(). The public
-- one resolves TRUE for role = 'owner' as well as 'admin'. 'owner' is an
-- ORG-level word in this codebase (nonprofit_team.role, tier 0 in
-- nonprofit_team_role_tier), not a platform grant, so the public function
-- hands cross-tenant PII to any user whose profile happens to carry it. The
-- _internal one is the hardened, canonical marker and is what this policy uses.
--
-- On membership: _internal.is_member_of_tenant(text) wraps
-- _internal.current_tenant_ids(), which is the UNION of nonprofit_team
-- (profile_id, status in active/approved/null) and nonprofit_admins (user_id,
-- same status set). Using the shared helper rather than an inline subquery
-- means this policy tracks the platform's single definition of membership
-- instead of forking a second one.
--
-- Claims with nonprofit_id IS NULL (is_new_organization = true) are handled
-- correctly by construction: is_member_of_tenant(NULL) compares id = NULL,
-- matches nothing, and returns false. Those claims stay visible to the
-- claimant and to platform admins only. That is the intended, fail-closed
-- outcome for a claim against an org that does not exist yet.
--
-- ---------------------------------------------------------------------------
-- Verified on the live database (project zdcbqrqriawuutsbambd) 2026-07-31:
--
--   1. The loose policy is still present and still role-shaped:
--      pg_policy -> "Authenticated users can view claims", polcmd='r',
--      polroles=NULL (PUBLIC), USING "(auth.role() = 'authenticated'::text)".
--   2. The correct sibling still exists: "Users can view their own claims",
--      polcmd='r', USING "(auth.email() = claimant_email)". Kept, untouched.
--   3. nonprofit_claims.nonprofit_id is `text` (nullable), which is the exact
--      parameter type of _internal.is_member_of_tenant(p_nonprofit_id text).
--      No cast is introduced.
--   4. RLS is enabled on the table (relrowsecurity = true).
--   5. _internal.is_member_of_tenant and _internal.is_platform_admin exist and
--      the `authenticated` role holds EXECUTE on both.
--   6. The pattern is already load-bearing in production: 40+ live policies
--      call these two helpers, e.g. phil_knowledge_chunks_select is
--      "(_internal.is_member_of_tenant(nonprofit_id) OR
--        _internal.is_platform_admin())".
--   7. Proven executable for the browser role, not merely assumed. The
--      `authenticated` role does NOT hold USAGE on schema _internal
--      (has_schema_privilege = false), so a DIRECT call fails with 42501.
--      Inside a stored policy expression the name is already resolved, so no
--      schema lookup happens at query time. Confirmed empirically:
--        begin; set local role authenticated;
--        select count(*) from public.phil_knowledge_chunks; rollback;
--      returned 0 with NO error against a table holding 72 rows, so the qual
--      really was evaluated per row and both _internal functions really ran.
--
-- Could this lock out a legitimate flow? No. Checked every consumer:
--   * src/components/dashboard/v2/views/platform-admin/ClaimsQueue.tsx reads
--     the whole queue through the browser client. It is a platform-admin
--     surface, so the _internal.is_platform_admin() branch keeps it working.
--   * src/api/domains/admin.ts:20 lists claims; same admin branch.
--   * admin.ts:156 createClaim and :184 updateClaim are INSERT/UPDATE, which
--     this migration does not touch. The INSERT policy "Users can create
--     claims" (WITH CHECK auth.email() = claimant_email) is unchanged, so
--     filing a claim still works for a signed-in claimant.
--   * A claimant checking their own claim status keeps access twice over:
--     through the retained sibling policy and through the first branch below.
--   * Live row count is 0, so no existing row can be orphaned by the change.
-- ---------------------------------------------------------------------------

begin;

-- The loose policy is the whole bug. Remove it; do not try to narrow it in
-- place, because a policy left beside a broad one is decorative.
drop policy if exists "Authenticated users can view claims" on public.nonprofit_claims;

-- Scoped replacement. Deliberately self-contained: it names all three parties
-- rather than leaning on the sibling policy to supply the claimant case, so
-- that reading this one policy tells you who can see a claim.
create policy "Claim participants and platform admins can view claims"
  on public.nonprofit_claims for select to authenticated
  using (
    auth.email() = claimant_email
    or _internal.is_member_of_tenant(nonprofit_id)
    or _internal.is_platform_admin()
  );

commit;

-- Post-apply verification:
--   1. a platform admin still sees the full ClaimsQueue
--   2. a claimant still sees their own claim (both while pending and after
--      review) and can still file a new one
--   3. an active member of the claimed org sees that org's claim
--   4. a signed-in user with no relationship to the org sees ZERO rows:
--        select count(*) from nonprofit_claims;  -- expect 0
--   5. anon still sees nothing (auth.email() and auth.uid() are both null)
