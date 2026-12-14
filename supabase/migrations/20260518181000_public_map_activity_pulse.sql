-- Activity pulse: tracks recent workspace activity on public map items.
-- Enables "active now" visual indicator on map markers.

-- 1. Add last_activity_at column
ALTER TABLE public.public_map_items
  ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_public_map_items_last_activity
  ON public.public_map_items (last_activity_at DESC NULLS LAST)
  WHERE is_published = true AND last_activity_at IS NOT NULL;

-- 2. Extend item_type CHECK to include 'program'
ALTER TABLE public.public_map_items
  DROP CONSTRAINT IF EXISTS public_map_items_item_type_check;

ALTER TABLE public.public_map_items
  ADD CONSTRAINT public_map_items_item_type_check CHECK (
    item_type = ANY (ARRAY['nonprofit_hq'::text, 'event'::text, 'campaign'::text, 'program'::text])
  );

-- Also extend source_table CHECK for programs
ALTER TABLE public.public_map_items
  DROP CONSTRAINT IF EXISTS public_map_items_source_table_check;

ALTER TABLE public.public_map_items
  ADD CONSTRAINT public_map_items_source_table_check CHECK (
    source_table = ANY (ARRAY['nonprofits'::text, 'nonprofit_events'::text, 'campaigns'::text, 'nonprofit_programs'::text])
  );

-- 3. Helper to touch HQ item's last_activity_at
CREATE OR REPLACE FUNCTION public.public_map_items_touch_hq(p_nonprofit_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.public_map_items
  SET last_activity_at = now(), updated_at = now()
  WHERE nonprofit_id = p_nonprofit_id
    AND item_type = 'nonprofit_hq'
    AND is_published = true;
END;
$$;

-- 4. Trigger on donations → touch HQ map item
CREATE OR REPLACE FUNCTION public.trg_donation_touch_map_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.public_map_items_touch_hq(NEW.nonprofit_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_donations_map_pulse ON public.donations;
CREATE TRIGGER trg_donations_map_pulse
  AFTER INSERT ON public.donations
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_donation_touch_map_item();

-- 5. Trigger on nonprofit_programs → touch HQ map item
CREATE OR REPLACE FUNCTION public.trg_program_touch_map_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.public_map_items_touch_hq(NEW.nonprofit_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_programs_map_pulse ON public.nonprofit_programs;
CREATE TRIGGER trg_programs_map_pulse
  AFTER INSERT OR UPDATE ON public.nonprofit_programs
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_program_touch_map_item();

-- 6. Add public_map_items to supabase_realtime publication
DO $$
DECLARE
  publication_name constant text := 'supabase_realtime';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = publication_name
      AND schemaname = 'public'
      AND tablename = 'public_map_items'
  ) THEN
    EXECUTE format('ALTER PUBLICATION %I ADD TABLE public.public_map_items', publication_name);
  END IF;
END;
$$;
