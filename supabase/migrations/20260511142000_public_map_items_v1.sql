-- Public map projection: one row per published map-visible entity (V1: HQ, events, campaigns).
-- Canonical data lives in nonprofits / nonprofit_events / campaigns; triggers keep this in sync.

CREATE TABLE IF NOT EXISTS public.public_map_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  item_type text NOT NULL,
  source_table text NOT NULL,
  source_id text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  title text,
  summary text,
  is_published boolean NOT NULL DEFAULT false,
  sort_priority integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT public_map_items_item_type_check CHECK (
    item_type = ANY (ARRAY['nonprofit_hq'::text, 'event'::text, 'campaign'::text])
  ),
  CONSTRAINT public_map_items_source_table_check CHECK (
    source_table = ANY (ARRAY['nonprofits'::text, 'nonprofit_events'::text, 'campaigns'::text])
  ),
  CONSTRAINT public_map_items_coords_check CHECK (
    latitude >= (-90::double precision)
    AND latitude <= (90::double precision)
    AND longitude >= (-180::double precision)
    AND longitude <= (180::double precision)
    AND NOT (latitude = 0::double precision AND longitude = 0::double precision)
  ),
  CONSTRAINT public_map_items_source_unique UNIQUE (source_table, source_id)
);

CREATE INDEX IF NOT EXISTS idx_public_map_items_nonprofit_id ON public.public_map_items (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_public_map_items_published_type ON public.public_map_items (is_published, item_type)
  WHERE is_published = true;

COMMENT ON TABLE public.public_map_items IS 'Published-only projection for public discovery map; synced from nonprofits, nonprofit_events, campaigns.';
COMMENT ON COLUMN public.public_map_items.source_id IS 'HQ: nonprofits.id; events/campaigns: source row uuid as text.';

CREATE OR REPLACE FUNCTION public.public_map_coord_ok(p_lat double precision, p_lng double precision)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_lat IS NOT NULL
    AND p_lng IS NOT NULL
    AND p_lat >= (-90::double precision)
    AND p_lat <= (90::double precision)
    AND p_lng >= (-180::double precision)
    AND p_lng <= (180::double precision)
    AND NOT (p_lat = 0::double precision AND p_lng = 0::double precision);
$$;

CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_nonprofit(p_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r RECORD;
BEGIN
  SELECT * INTO r FROM public.nonprofits WHERE id = p_id;
  IF NOT FOUND THEN
    DELETE FROM public.public_map_items WHERE source_table = 'nonprofits' AND source_id = p_id;
    RETURN;
  END IF;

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
        'plan_type', r.plan_type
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

CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  e RECORD;
  nlat double precision;
  nlng double precision;
  plat double precision;
  plng double precision;
BEGIN
  SELECT ev.* INTO e FROM public.nonprofit_events ev WHERE ev.id = p_event_id;
  IF NOT FOUND THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'nonprofit_events' AND source_id = p_event_id::text;
    RETURN;
  END IF;

  SELECT n.latitude, n.longitude INTO nlat, nlng
  FROM public.nonprofits n
  WHERE n.id = e.nonprofit_id;

  IF COALESCE(e.is_published, false) = true
    AND COALESCE(e.is_public, true) = true
    AND e.event_date > now()
    AND public.public_map_coord_ok(nlat, nlng)
  THEN
    IF public.public_map_coord_ok(e.latitude, e.longitude) THEN
      plat := e.latitude;
      plng := e.longitude;
    ELSE
      plat := nlat;
      plng := nlng;
    END IF;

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
      e.nonprofit_id,
      'event',
      'nonprofit_events',
      e.id::text,
      plat,
      plng,
      e.title,
      LEFT(COALESCE(e.description, ''), 500),
      true,
      0,
      jsonb_build_object(
        'event_id', e.id,
        'event_date', e.event_date,
        'uses_nonprofit_hq_coords', NOT public.public_map_coord_ok(e.latitude, e.longitude)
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
    WHERE source_table = 'nonprofit_events' AND source_id = p_event_id::text;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_map_items_sync_from_campaign(p_campaign_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  c RECORD;
  nlat double precision;
  nlng double precision;
BEGIN
  SELECT * INTO c FROM public.campaigns WHERE id = p_campaign_id;
  IF NOT FOUND THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'campaigns' AND source_id = p_campaign_id::text;
    RETURN;
  END IF;

  SELECT n.latitude, n.longitude INTO nlat, nlng
  FROM public.nonprofits n
  WHERE n.id = c.nonprofit_id;

  IF COALESCE(c.show_on_map, false) = true
    AND c.status = 'active'::text
    AND public.public_map_coord_ok(nlat, nlng)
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
      c.nonprofit_id,
      'campaign',
      'campaigns',
      c.id::text,
      nlat,
      nlng,
      c.name,
      LEFT(COALESCE(c.map_description, c.description, ''), 500),
      true,
      0,
      jsonb_build_object(
        'campaign_id', c.id,
        'show_on_map', true,
        'uses_nonprofit_hq_coords', true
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
    WHERE source_table = 'campaigns' AND source_id = p_campaign_id::text;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_map_items_after_nonprofit_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  rec_e RECORD;
  rec_c RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  PERFORM public.public_map_items_sync_from_nonprofit(NEW.id);
  FOR rec_e IN SELECT id FROM public.nonprofit_events WHERE nonprofit_id = NEW.id LOOP
    PERFORM public.public_map_items_sync_from_event(rec_e.id);
  END LOOP;
  FOR rec_c IN SELECT id FROM public.campaigns WHERE nonprofit_id = NEW.id LOOP
    PERFORM public.public_map_items_sync_from_campaign(rec_c.id);
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_map_items_after_event_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'nonprofit_events' AND source_id = OLD.id::text;
    RETURN OLD;
  END IF;
  PERFORM public.public_map_items_sync_from_event(NEW.id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_map_items_after_campaign_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.public_map_items
    WHERE source_table = 'campaigns' AND source_id = OLD.id::text;
    RETURN OLD;
  END IF;
  PERFORM public.public_map_items_sync_from_campaign(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_public_map_items_nonprofits ON public.nonprofits;
CREATE TRIGGER tr_public_map_items_nonprofits
  AFTER INSERT OR UPDATE OF
    id, status, latitude, longitude, name, category, quality_tier, plan_type, is_priority
  ON public.nonprofits
  FOR EACH ROW
  EXECUTE FUNCTION public.public_map_items_after_nonprofit_row();

DROP TRIGGER IF EXISTS tr_public_map_items_nonprofit_events ON public.nonprofit_events;
CREATE TRIGGER tr_public_map_items_nonprofit_events
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.public_map_items_after_event_row();

DROP TRIGGER IF EXISTS tr_public_map_items_campaigns ON public.campaigns;
CREATE TRIGGER tr_public_map_items_campaigns
  AFTER INSERT OR UPDATE OR DELETE ON public.campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.public_map_items_after_campaign_row();

ALTER TABLE public.public_map_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY public_map_items_select_published
  ON public.public_map_items
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

GRANT SELECT ON public.public_map_items TO anon;
GRANT SELECT ON public.public_map_items TO authenticated;

-- One-time backfill (idempotent via upserts in sync functions)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.nonprofits WHERE status = 'active'::text LOOP
    PERFORM public.public_map_items_sync_from_nonprofit(r.id);
  END LOOP;
  FOR r IN SELECT id FROM public.nonprofit_events LOOP
    PERFORM public.public_map_items_sync_from_event(r.id);
  END LOOP;
  FOR r IN SELECT id FROM public.campaigns LOOP
    PERFORM public.public_map_items_sync_from_campaign(r.id);
  END LOOP;
END $$;
