-- Project published nonprofit_locations into public_map_items so the discovery map, the public
-- API, and the embed all read ONE published, anon-readable source. Mirrors the existing
-- sync-from-nonprofit / event / campaign pattern in 20260511142000_public_map_items_v1.sql.
-- Additive (widens two CHECK constraints, adds one sync function and one trigger). No data loss.
--
-- Known gap (follow-up): flipping a parent org to status <> 'active' does not yet re-sync its
-- location projection rows (the existing nonprofit trigger only re-syncs HQ/events/campaigns).
-- Org-lifecycle cleanup of location projections is handled by the re-source agent for now.

-- 1. Widen the allowed item_type and source_table to include locations.
ALTER TABLE public.public_map_items
  DROP CONSTRAINT IF EXISTS public_map_items_item_type_check;
ALTER TABLE public.public_map_items
  ADD CONSTRAINT public_map_items_item_type_check CHECK (
    item_type = ANY (ARRAY['nonprofit_hq'::text, 'event'::text, 'campaign'::text, 'nonprofit_location'::text])
  );

ALTER TABLE public.public_map_items
  DROP CONSTRAINT IF EXISTS public_map_items_source_table_check;
ALTER TABLE public.public_map_items
  ADD CONSTRAINT public_map_items_source_table_check CHECK (
    source_table = ANY (ARRAY['nonprofits'::text, 'nonprofit_events'::text, 'campaigns'::text, 'nonprofit_locations'::text])
  );

-- 2. Sync one location row into the published projection (or remove it if no longer eligible).
CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_location(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  l RECORD;
  org RECORD;
BEGIN
  SELECT * INTO l FROM public.nonprofit_locations WHERE id = p_id;
  IF NOT FOUND THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'nonprofit_locations' AND source_id = p_id::text;
    RETURN;
  END IF;

  SELECT n.id, n.name, n.status, n.category, n.quality_tier, n.plan_type
  INTO org
  FROM public.nonprofits n
  WHERE n.id = l.nonprofit_id;

  IF FOUND
    AND org.status = 'active'::text
    AND l.is_published = true
    AND l.status = 'active'::text
    AND l.deleted_at IS NULL
    AND public.public_map_coord_ok(l.latitude, l.longitude)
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
      l.nonprofit_id,
      'nonprofit_location',
      'nonprofit_locations',
      l.id::text,
      l.latitude,
      l.longitude,
      COALESCE(l.label, org.name),
      NULL,
      true,
      CASE WHEN l.is_primary THEN 1 ELSE 0 END,
      jsonb_build_object(
        'location_id', l.id,
        'location_type', l.location_type,
        'linked_program_id', l.linked_program_id,
        'is_primary', l.is_primary,
        'org_name', org.name,
        'category', org.category,
        'quality_tier', org.quality_tier,
        'verification_status', l.verification_status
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
    DELETE FROM public.public_map_items
    WHERE source_table = 'nonprofit_locations' AND source_id = p_id::text;
  END IF;
END;
$$;

-- 3. Row trigger on nonprofit_locations keeps the projection in sync.
CREATE OR REPLACE FUNCTION public.public_map_items_after_location_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'nonprofit_locations' AND source_id = OLD.id::text;
    RETURN OLD;
  END IF;
  PERFORM public.public_map_items_sync_from_location(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_public_map_items_nonprofit_locations ON public.nonprofit_locations;
CREATE TRIGGER tr_public_map_items_nonprofit_locations
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_locations
  FOR EACH ROW
  EXECUTE FUNCTION public.public_map_items_after_location_row();

-- 4. Idempotent backfill (no rows yet at apply time; safe to re-run).
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.nonprofit_locations LOOP
    PERFORM public.public_map_items_sync_from_location(r.id);
  END LOOP;
END $$;
