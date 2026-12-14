-- Hold the demo row, and queue the wrong-scale rows for re-enrichment.
--
-- Two separate corrections to live map data, both scoped to named ids.
--
-- 1. "Mind Light Demo Nonprofit" (ein 00-0000000) survived the 7/29 fixture purge and is
--    still rendering on the public map. It clears the publish gate's test_fixture_name
--    check only because its name does not contain the word "test". It is held the same way
--    the All Peoples duplicate was: pending_review, reason recorded, reversible, not deleted.
--
-- 2. Three of the five active rows carry operating_scale = 'global' and should not.
--    Both Centers for Spiritual Living rows are single-site centers (Redondo Beach and Seal
--    Beach), and the demo row is not a real organization. operating_scale decides which zoom
--    tiers a pin renders at (OPERATING_SCALES_BY_TIER in discoveryGeographicScope.ts), so a
--    wrong 'global' puts a neighborhood organization on the world view. Every one of them
--    also has a null operating_scale_rationale, so there is no audit trail for the value.
--
--    NOT FIXED HERE, and the reason matters. Introspection before writing this showed all
--    four already carry ai_enriched_at = null, so they are ALREADY selectable by the enrich
--    batch (.is('ai_enriched_at', null)). There is no stamp to clear. What is missing is a
--    run, and a run is currently impossible: GEMINI_API_KEY is unset in Supabase secrets, so
--    taskEnrich throws before doing any work. scout is one of eight functions that read that
--    key. Setting it is a human action, so the scale repair is blocked on that, not on code.
--
--    Setting a scale by hand here was the tempting alternative and is the wrong one: it
--    would repeat the original mistake with a different author and still leave the rationale
--    empty. The rows are already queued; they need the key.
--
-- Scoped to one row and guarded, so a re-run is a no-op rather than a second mutation.

update public.nonprofits
set
  status = 'pending_review',
  data_sources = coalesce(data_sources, '{}'::jsonb) || jsonb_build_object(
    'publish_gate', 'held:demo_fixture',
    'held_note', 'Demo organization, not a real nonprofit. Survived the 2026-07-29 fixture purge because its name does not contain the word "test".'
  )
where ein = '00-0000000'
  and status = 'active';
