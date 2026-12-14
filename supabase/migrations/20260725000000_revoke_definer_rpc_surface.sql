-- Close the SECURITY DEFINER RPC surface.
--
-- A SECURITY DEFINER function runs as its owner and bypasses RLS by design, so
-- every one reachable through PostgREST is only as safe as the check it performs
-- on itself. The advisor reports 85 such functions callable through the API on
-- this project: 58 by `authenticated` and 27 by `anon`.
--
-- This migration removes the grants that were never meant to exist. It does NOT
-- change a single function body, so nothing it touches can change behaviour for a
-- caller that was already authorized. Trigger functions do not need EXECUTE to
-- fire from a trigger, and every function revoked in full below is referenced
-- nowhere in the application except the generated `src/types/supabase.ts`.
--
-- Verified before writing: hidden nonprofits = 0 and search codes = 0, so
-- `reveal_hidden_nonprofit` is inert today; it is deliberately left alone here
-- because `src/utils/hiddenNonprofits.ts` calls it and the entropy question
-- belongs with the feature owner, not with a revoke.

-- ── 1. Trigger functions: never callable, only firable ───────────────────────
-- These return `trigger`. Exposure through /rest/v1/rpc/ lets a caller run the
-- body outside the row context it was written for, which is what makes an
-- integrity guard bypassable and a queue-writer spammable.

revoke execute on function public.enforce_profile_authority_columns() from anon, authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated;
revoke execute on function public.expire_stale_pending_invitations() from anon, authenticated;
revoke execute on function public.enqueue_phil_knowledge_index() from anon, authenticated;
revoke execute on function public.enqueue_phil_knowledge_index_workspace_file() from anon, authenticated;
revoke execute on function public.public_map_items_after_campaign_row() from anon, authenticated;
revoke execute on function public.public_map_items_after_event_row() from anon, authenticated;
revoke execute on function public.public_map_items_after_location_row() from anon, authenticated;
revoke execute on function public.public_map_items_after_nonprofit_row() from anon, authenticated;
revoke execute on function public.trg_donation_touch_map_item() from anon, authenticated;
revoke execute on function public.trg_program_touch_map_item() from anon, authenticated;

-- ── 2. Public-map sync helpers: internal, and completely unguarded ───────────
-- These carry no authorization check of any kind and write to `public_map_items`,
-- the table behind the public Giving Map. `public_map_items_touch_hq` bumps
-- `last_activity_at` for an arbitrary nonprofit id, and the `sync_from_*` family
-- inserts and deletes map rows for an arbitrary source id. Both are reachable by
-- `anon` today, which makes map presence and recency writable by anyone.

revoke execute on function public.public_map_items_touch_hq(p_nonprofit_id text) from anon, authenticated;
revoke execute on function public.public_map_items_sync_from_nonprofit(p_id text) from anon, authenticated;
revoke execute on function public.public_map_items_sync_from_campaign(p_campaign_id uuid) from anon, authenticated;
revoke execute on function public.public_map_items_sync_from_event(p_event_id uuid) from anon, authenticated;
revoke execute on function public.public_map_items_sync_from_location(p_id uuid) from anon, authenticated;

-- ── 3. Inverted guard: authorized callers checked, anonymous ones waved past ──
-- `refresh_foundation_matches_for_nonprofit` guards membership only inside
-- `if auth.uid() is not null then ...`, so an anonymous caller skips the check
-- entirely and proceeds to write `foundation_nonprofit_matches` for any nonprofit
-- id, while driving the expensive `match_foundations_for_nonprofit` scoring pass.
-- The authenticated path is correctly guarded (and checks status = 'active'), so
-- only the anon grant is removed here. The body still deserves a fix so the guard
-- is unconditional; that is a behaviour change and belongs in its own unit.

revoke execute on function public.refresh_foundation_matches_for_nonprofit(p_nonprofit_id text, p_limit integer) from anon;

-- ── 4. Platform-admin financials: guard is sound, the grant is not ───────────
-- `get_admin_unified_financials` raises unless `profiles.role = 'admin'`, and an
-- anonymous caller has a null `auth.uid()`, so it already fails closed. The grant
-- is removed as defence in depth: this returns Mind Light's own revenue, vendor
-- invoices and expense reimbursements, and it should not be one privilege
-- escalation away from an unauthenticated caller. `authenticated` is retained
-- because `src/api/domains/financials.ts` calls it.

revoke execute on function public.get_admin_unified_financials(start_date date, end_date date) from anon;

-- ── 5. Avatars bucket: fetchable, not listable ──────────────────────────────
-- The public `avatars` bucket has a broad SELECT policy on `storage.objects`,
-- which lets any client enumerate every object rather than fetch a known URL.
-- Public buckets serve object URLs without this, so listing is pure exposure.
-- Dropping the policy keeps existing avatar URLs working and stops enumeration.

drop policy if exists "Public read access for avatar objects" on storage.objects;
