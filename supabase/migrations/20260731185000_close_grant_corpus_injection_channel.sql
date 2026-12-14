-- 20260731185000_close_grant_corpus_injection_channel.sql
-- SECURITY (HIGH): stop an arbitrary signup from planting attacker-controlled
-- text in the shared grant corpus that every tenant's AI agent then reads.
--
-- PROPOSED. NOT APPLIED. Human-gated (ESCALATE-class: shared-corpus RLS).
-- APPLIED TO PRODUCTION. The line above was true when written and is kept for
-- history. Confirmed 2026-08-03 by ledger (version 20260731185000) and BY
-- OBJECT, all three parts:
--   * A. grant_sync_queue's INSERT policy is "Org members can enqueue their own
--     uploads", WITH CHECK carrying the EXISTS over
--     _internal.current_tenant_ids(). "Users can insert their own uploads" is
--     gone.
--   * B. pg_get_triggerdef(tr_force_untrusted_grants_undiscoverable) reads
--     BEFORE INSERT OR UPDATE ON public.grant_opportunities FOR EACH ROW, and
--     pg_get_functiondef of its function carries the
--     source IS NULL OR source = 'user_uploaded_rfp' coercion.
--   * C. the grant_opportunities INSERT policy is "Grant opportunities can be
--     created by platform admins" WITH CHECK _internal.is_platform_admin(). The
--     dead auth.jwt() ->> 'role' = 'admin' form is gone.
-- 2026-08-03 is the confirmation date. The ledger has no applied-at column, so
-- the date this was actually applied is not recoverable from it.
--
-- The chain, end to end:
--   1. any authenticated user INSERTs a grant_sync_queue row. The live policy
--      "Users can insert their own uploads" is TO PUBLIC with
--      WITH CHECK (auth.uid() = uploaded_by). It proves you are you. It does
--      not ask whether you belong to anything.
--   2. grant-worker (service role, RLS bypassed) fetches the document and
--      writes its raw text into grant_opportunities.full_text_content, then
--      runs the Gemini extractor over it into ai_grant_summary, summary,
--      key_requirements, hidden_requirements and description.
--   3. grant_opportunities.is_discoverable DEFAULTs to true.
--   4. match_grant_opportunities_for_nonprofit filters on
--      `g.is_discoverable = true` and is otherwise UNSCOPED: the corpus has no
--      org column and its SELECT policy is USING (true) for all authenticated
--      users. So the row reaches every tenant.
--
-- Worth stating precisely, because it changes what "injection" means here:
-- match_grant_opportunities_for_nonprofit does NOT return full_text_content.
-- The attacker's raw text is laundered through the extractor into summary,
-- ai_grant_summary, key_requirements and hidden_requirements, and THOSE are
-- returned into agent context. Sanitising only full_text_content would miss it.
-- The worker-side fix is a separate cell; this migration closes the DB-level
-- door so a worker bug cannot reach discovery on its own.
--
-- =========================================================================
-- A. Require organization membership to enqueue.
--
-- IMPORTANT SHAPE CONSTRAINT, verified live: grant_sync_queue has NO org
-- column. Its full column set on prod is id, source_url, storage_path, type,
-- uploaded_by, status, error_message, country_code, language, processed_at,
-- created_at, updated_at. There is therefore no "target organization" to scope
-- the INSERT against, and this policy CANNOT express "member of the org this
-- upload is for". What it can express, and what it does, is "the caller is an
-- active member of at least one organization". That converts the queue from
-- open-to-the-internet-after-one-signup into open-to-onboarded-orgs, which is
-- the available reduction in blast radius, not a complete tenant scoping.
-- Making it truly per-org needs a nonprofit_id column on the queue and is
-- called out below as the follow-up.
--
-- Membership is asked via _internal.current_tenant_ids(), the platform's single
-- definition (nonprofit_team UNION nonprofit_admins, status in active/approved
-- or null), rather than a second inline definition that could drift from it.
-- =========================================================================
--
-- =========================================================================
-- B. Make user-submitted corpus rows structurally undiscoverable.
--
-- Choosing the mechanism required introspecting how `source` actually
-- distinguishes the two paths, and the answer is: ON THE PATH THAT MATTERS,
-- IT DOES NOT.
--
--   * grant-api (supabase/functions/grant-api/index.ts:638) stamps
--     source = 'user_uploaded_rfp' and spreads mapGeminiNofoExtractToGrantColumns,
--     which sets is_discoverable = false. Both live rows with that source are
--     is_discoverable = false. This path is already safe in application code.
--   * grant-worker (supabase/functions/grant-worker/index.ts) inserts
--     `source: discoverySource`, read from grant_sync_queue.source. That column
--     DOES NOT EXIST on production (verified: the queue has no `source`,
--     `discovered_title` or `discovered_funder_name` column). The worker
--     destructures only `data` and ignores the PostgREST error, so the read
--     degrades silently to null and the row lands with source = NULL. The
--     worker never sets is_discoverable, so it takes the DEFAULT true.
--
-- So the untrusted row that actually reaches discovery is the NULL-source one,
-- and a CHECK keyed on source = 'user_uploaded_rfp' would have closed the door
-- that was already shut while leaving the open one open. The guard below keys
-- on BOTH untrusted shapes: source IS NULL, or source = 'user_uploaded_rfp'.
--
-- Mechanism chosen: a BEFORE INSERT OR UPDATE trigger that COERCES
-- is_discoverable to false. Rejected alternatives, and why:
--   * Flip the column DEFAULT to false. Rejected: no curated ingestor sets
--     is_discoverable explicitly (grepped supabase/functions: the only writer
--     is mapGeminiNofoExtractToGrantColumns, which sets false). Flipping the
--     default would silently de-list the ENTIRE curated pipeline. That is a
--     real lockout: grant discovery would go dark for every org.
--   * A CHECK constraint that rejects the row. Rejected: the worker insert
--     would then error instead of landing, breaking the upload feature outright
--     and leaving the queue item in a retry loop. Coercion keeps the feature
--     working and removes only the dangerous property.
--   * An allowlist of curated source strings. Rejected: a new state portal
--     would start failing on day one, and the allowlist becomes a maintenance
--     trap. Keying on the two untrusted shapes means any future curated source
--     with a non-null label keeps working untouched.
--
-- Platform admins retain an explicit override, so a genuinely good uploaded RFP
-- can still be published deliberately rather than by default.
-- =========================================================================
--
-- =========================================================================
-- C. Make the grant_opportunities INSERT policy honest.
--
-- The live policy is WITH CHECK ((auth.jwt() ->> 'role') = 'admin'). That is
-- the PostgREST role claim, which GoTrue sets to 'authenticated' and which a
-- user cannot write. It is therefore false for literally everyone: the corpus
-- is currently fail-closed BY ACCIDENT, not by design. Its neighbouring UPDATE
-- policy correctly reads profiles.role. This aligns the two.
--
-- READ THIS BEFORE "FIXING" THE OLD FORM: auth.jwt() ->> 'role' is one letter
-- away from auth.jwt() -> 'user_metadata' ->> 'role', and user_metadata IS
-- user-writable through supabase.auth.updateUser(). Anyone who "repairs" this
-- policy by reaching into user_metadata converts a corpus that nobody can write
-- into one that ANY user can write at will, which is a full privilege
-- escalation straight into every tenant's agent context. The authority marker
-- for this codebase is profiles.role, read through _internal.is_platform_admin().
-- Never a JWT claim.
--
-- Note this branch WIDENS access: from "nobody" to "platform admins". That is
-- deliberate, and it is the point of the change. _internal.is_platform_admin()
-- resolves role in ('platform_admin','admin','superadmin'); profiles_role_check
-- only permits 'admin' of those three, so today this is exactly equivalent to
-- the UPDATE policy's profiles.role = 'admin', with no practical widening
-- beyond it. After 20260731184000 a user cannot self-assign that role.
-- =========================================================================
--
-- ---------------------------------------------------------------------------
-- Verified on the live database (project zdcbqrqriawuutsbambd) 2026-07-31:
--   1. grant_sync_queue INSERT policy is still "Users can insert their own
--      uploads", polcmd='a', polroles=NULL (PUBLIC),
--      WITH CHECK "(auth.uid() = uploaded_by)". No membership test.
--   2. grant_opportunities SELECT policy is still USING (true) TO authenticated,
--      and the table still has no org column.
--   3. is_discoverable column_default is still 'true'.
--   4. Corpus size 537 rows across 11 non-null source values
--      (simpler_grants_gov 250, state 108, ca_state_portal 100, federal 51,
--      california_state_portal 8, nevada_state_portal 6, simpler_grants 4,
--      california_grants_portal 3, dev_seed 3, user_uploaded_rfp 2,
--      grants.gov 2). ZERO rows have source IS NULL, so the coercion below
--      changes no existing row.
--   5. Both user_uploaded_rfp rows are already is_discoverable = false; all 535
--      curated rows are is_discoverable = true and keep that state.
--   6. match_grant_opportunities_for_nonprofit and match_grant_opportunities
--      both filter is_discoverable, so this guard actually closes the retrieval
--      path rather than only marking a flag.
--   7. grant_sync_queue currently holds 0 rows.
--   8. grant-ingestor always stamps a non-null source ('state', 'federal',
--      'california'), so the curated pipeline never trips the NULL branch.
--
-- Could this lock out a legitimate flow? Checked each:
--   * Browser uploads: there is NO grant_sync_queue writer anywhere in src/ or
--     api/ (only the generated type). Nothing in the web app can be broken by
--     tightening this INSERT policy today.
--   * Phil's live-scan writeback (grantLiveScan.port.ts) enqueues from an Edge
--     function; service-role callers bypass RLS entirely, and a user-JWT caller
--     is by definition operating inside an org they belong to, so the
--     membership test passes.
--   * grant-ingestor / grant-worker run as service role: RLS bypassed, and
--     their curated inserts carry a non-null source so the coercion is inert.
--   * The user-upload feature keeps working end to end. The row still lands and
--     is still readable (SELECT is USING (true)); it just cannot enter the
--     shared retrieval set.
--   * Genuinely new curated sources keep default discoverability, because the
--     guard keys on "no source label" rather than on an allowlist.
--
-- Follow-ups this migration deliberately does NOT do (out of scope, flagged):
--   * grant_sync_queue has no nonprofit_id, so per-org scoping is impossible
--     until one is added. Additive column + backfill, separate cell.
--   * grant_opportunities.full_text_content is still written verbatim from a
--     fetched document. Sanitising it is the worker cell's job.
--   * PROD DRIFT, escalate: grant-worker reads grant_sync_queue.source,
--     discovered_title and discovered_funder_name, none of which exist on
--     production. The discovery-attribution migration was never applied. This
--     migration does not add them; it only refuses to depend on them.
-- ---------------------------------------------------------------------------

begin;

-- A. Enqueueing requires an organization, not merely an account.
drop policy if exists "Users can insert their own uploads" on public.grant_sync_queue;

create policy "Org members can enqueue their own uploads"
  on public.grant_sync_queue for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (
      exists (select 1 from _internal.current_tenant_ids())
      or _internal.is_platform_admin()
    )
  );

-- B. A row with no trusted provenance may never be discoverable.
--    public.is_admin() is used rather than _internal.is_platform_admin()
--    because a plpgsql body resolves names at RUNTIME. SECURITY DEFINER makes
--    that resolution happen as the function owner, which does hold USAGE on
--    _internal, but public.is_admin() removes the dependency on the owner
--    entirely and matches enforce_profile_authority_columns. The two are
--    equivalent under profiles_role_check.
create or replace function public.force_untrusted_grants_undiscoverable()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  -- Untrusted provenance is either an explicit user upload, or no source label
  -- at all (which is what the grant-worker queue path produces on prod today).
  if (new.source is null or new.source = 'user_uploaded_rfp')
     and coalesce(new.is_discoverable, true) then
    -- A platform admin may publish such a row on purpose. Service-role callers
    -- (the worker) have no auth.uid(), so is_admin() is false for them and the
    -- coercion applies, which is exactly the intent.
    if not public.is_admin() then
      new.is_discoverable := false;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tr_force_untrusted_grants_undiscoverable on public.grant_opportunities;
create trigger tr_force_untrusted_grants_undiscoverable
  before insert or update on public.grant_opportunities
  for each row
  execute function public.force_untrusted_grants_undiscoverable();

-- C. Replace the claim-shaped INSERT policy with the profiles.role check the
--    neighbouring UPDATE policy already uses.
drop policy if exists "Grant opportunities can be created by admins" on public.grant_opportunities;

create policy "Grant opportunities can be created by platform admins"
  on public.grant_opportunities for insert to authenticated
  with check (_internal.is_platform_admin());

commit;

-- Post-apply verification:
--   1. a signed-in user with NO org membership cannot enqueue:
--        insert into grant_sync_queue (type, uploaded_by, source_url)
--        values ('user_upload', auth.uid(), 'https://example.com');  -- 42501
--   2. a member of any active org CAN still enqueue the same row
--   3. drain a user_upload item through grant-worker and confirm the landed
--      grant_opportunities row has is_discoverable = false
--   4. that row does NOT appear in
--        select * from match_grant_opportunities_for_nonprofit('<org id>');
--   5. the curated corpus is untouched:
--        select count(*) from grant_opportunities where is_discoverable;
--      -- expect 535, unchanged
--   6. a platform admin can still INSERT a corpus row from the browser client,
--      and can still flip a user-uploaded row to is_discoverable = true
