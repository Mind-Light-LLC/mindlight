-- 20260812144736_public_map_items_glance_metadata.sql
--
-- Allocated by: npm run migrations:new -- public_map_items_glance_metadata
--
-- T142: the public giving map serves T0 presence (pin) and T1 glance (hover/tap
-- card: name, category, city/state, verified, logo) from ONE public_map_items
-- row, for every client (web now, iPhone/wearables later). The contract lives
-- server-side in the projection, not in client discipline, so the sync function
-- that builds nonprofit_hq rows must carry every T1 field in metadata.
--
-- Verified against the LIVE database 2026-08-12 (pg_get_functiondef): the live
-- public_map_items_sync_from_nonprofit writes metadata with exactly
-- {category, quality_tier, plan_type, accepts_donations, giving_methods}.
-- Missing for T1 glance + marker rendering: logo_url, city, state, country,
-- operating_scale, verification_status, verified, estimated_budget_tier.
--
-- ADDITIVE ONLY:
--   1. CREATE OR REPLACE the sync function with the extended metadata object.
--      CREATE OR REPLACE preserves the live ACL ({postgres, service_role}
--      only, verified via pg_proc.proacl 2026-08-12); the explicit REVOKEs
--      below are belt and braces per the born-granted-to-PUBLIC gotcha.
--   2. Backfill the existing nonprofit_hq rows in place (metadata || new keys)
--      so the fleet does not depend on a nonprofits write to re-sync each row.
--
-- What each added key serves (all read by src/features/map adapter + hover card):
--   logo_url              pin face (site-confirmed logos landed 2026-08-11)
--   city, state           T1 glance "place" line
--   country               non-US HQ handling in the operating-scale tier gate
--   operating_scale       zoom-tier caps (local/regional/national/global)
--   verification_status   canonical earned-verification field (client helpers
--                          read it verbatim; only document_verified /
--                          fully_verified count)
--   verified              server-computed convenience boolean for thin clients
--                          (same rule the web adapter applies:
--                          verification_status in the two earned states OR
--                          plan_type = 'verified_partner')
--   estimated_budget_tier coarse budget band for the org-size filter (band,
--                          not a dollar figure)
--
-- NO RLS change: public_map_items keeps its existing anon SELECT on published
-- rows. No new function, no new table, no destructive statement.

CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_nonprofit(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  v_accepts boolean;
  v_verified boolean;
BEGIN
  SELECT * INTO r FROM public.nonprofits WHERE id = p_id;
  IF NOT FOUND THEN
    DELETE FROM public.public_map_items WHERE source_table = 'nonprofits' AND source_id = p_id;
    RETURN;
  END IF;

  v_accepts := COALESCE(r.allow_donations, false)
    AND r.stripe_account_id IS NOT NULL
    AND COALESCE(r.charges_enabled, false)
    AND r.verification_status IN ('document_verified', 'fully_verified');

  -- Same rule the web adapter applies (src/features/map/utils/publicMapFeed.ts):
  -- earned verification, plus the verified_partner plan (pinned product rule).
  v_verified := r.verification_status IN ('document_verified', 'fully_verified')
    OR r.plan_type = 'verified_partner';

  IF r.status = 'active'::text
    AND public.public_map_coord_ok(r.latitude, r.longitude)
  THEN
    INSERT INTO public.public_map_items (
      nonprofit_id,
      item_type,
      source_table,
      source_id,
      latitude,
      longitude,
      title,
      summary,
      is_published,
      sort_priority,
      metadata,
      updated_at
    )
    VALUES (
      r.id,
      'nonprofit_hq',
      'nonprofits',
      r.id,
      r.latitude,
      r.longitude,
      r.name,
      NULL,
      true,
      CASE WHEN COALESCE(r.is_priority, false) THEN 1 ELSE 0 END,
      jsonb_build_object(
        'category', r.category,
        'quality_tier', r.quality_tier,
        'plan_type', r.plan_type,
        'accepts_donations', v_accepts,
        'giving_methods', CASE
          WHEN v_accepts
            THEN jsonb_build_array('card', 'wallet', 'bank', 'cashapp')
          ELSE '[]'::jsonb
        END,
        'logo_url', r.logo_url,
        'city', r.city,
        'state', r.state,
        'country', r.country,
        'operating_scale', r.operating_scale,
        'verification_status', r.verification_status,
        'verified', v_verified,
        'estimated_budget_tier', r.estimated_budget_tier
      ),
      now()
    )
    ON CONFLICT (source_table, source_id) DO UPDATE SET
      nonprofit_id = EXCLUDED.nonprofit_id,
      item_type = EXCLUDED.item_type,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude,
      title = EXCLUDED.title,
      summary = EXCLUDED.summary,
      is_published = EXCLUDED.is_published,
      sort_priority = EXCLUDED.sort_priority,
      metadata = EXCLUDED.metadata,
      updated_at = now();
  ELSE
    DELETE FROM public.public_map_items WHERE source_table = 'nonprofits' AND source_id = p_id;
  END IF;
END;
$function$;

-- Belt and braces: the live ACL is {postgres, service_role} only and
-- CREATE OR REPLACE preserves it, but state it so the file stands alone.
REVOKE EXECUTE ON FUNCTION public.public_map_items_sync_from_nonprofit(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.public_map_items_sync_from_nonprofit(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.public_map_items_sync_from_nonprofit(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.public_map_items_sync_from_nonprofit(text) TO service_role;

-- Backfill the rows that already exist. metadata || jsonb_build_object keeps
-- every key the live sync already wrote and adds the glance keys in place.
UPDATE public.public_map_items pmi
SET
  metadata = COALESCE(pmi.metadata, '{}'::jsonb) || jsonb_build_object(
    'logo_url', n.logo_url,
    'city', n.city,
    'state', n.state,
    'country', n.country,
    'operating_scale', n.operating_scale,
    'verification_status', n.verification_status,
    'verified', (
      n.verification_status IN ('document_verified', 'fully_verified')
      OR n.plan_type = 'verified_partner'
    ),
    'estimated_budget_tier', n.estimated_budget_tier
  ),
  updated_at = now()
FROM public.nonprofits n
WHERE pmi.source_table = 'nonprofits'
  AND pmi.item_type = 'nonprofit_hq'
  AND n.id = pmi.source_id;
