-- Giving signal on the public map projection.
-- The HQ sync now computes accepts_donations (the same four-part gate as
-- supabase/functions/_shared/donationEligibility.ts: allow_donations on,
-- connected Stripe account, charges enabled, verification_status in
-- document_verified/fully_verified) plus the giving_methods rails list into
-- public_map_items.metadata, so the map can show donation readiness without
-- exposing any payment identifiers. Additive only: no table shape change,
-- projection metadata only. Rails list mirrors DONATION_PAYMENT_METHOD_TYPES
-- in stripeDonationCheckout.ts (card implies Apple Pay / Google Pay wallets
-- at Stripe-hosted Checkout).

CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_nonprofit(p_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r RECORD;
  v_accepts boolean;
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
        END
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
$$;

-- The nonprofits trigger must also fire when any gate input changes, so the
-- projection's giving signal never goes stale.
DROP TRIGGER IF EXISTS tr_public_map_items_nonprofits ON public.nonprofits;
CREATE TRIGGER tr_public_map_items_nonprofits
  AFTER INSERT OR UPDATE OF
    id, status, latitude, longitude, name, category, quality_tier, plan_type, is_priority,
    allow_donations, charges_enabled, verification_status, stripe_account_id
  ON public.nonprofits
  FOR EACH ROW
  EXECUTE FUNCTION public.public_map_items_after_nonprofit_row();

-- Refresh existing HQ projection rows so the metadata carries the giving
-- signal immediately (idempotent upserts; same pattern as the v1 backfill).
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.nonprofits WHERE status = 'active'::text LOOP
    PERFORM public.public_map_items_sync_from_nonprofit(r.id);
  END LOOP;
END $$;
