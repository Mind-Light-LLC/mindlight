-- Persist the private auction catalog that previously existed only in each
-- browser's localStorage. Items are scoped to a nonprofit and may optionally
-- be assigned to one of its events; this does not create public bidding.

CREATE TABLE IF NOT EXISTS public.event_auction_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id      text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- `nonprofit_id` remains the live tenant key until its planned UUID
  -- migration. This deterministic UUID gives warehouse consumers one stable
  -- UUID-shaped key without letting the client choose a tenant.
  tenant_id         uuid NOT NULL GENERATED ALWAYS AS (
    (
      substr(md5(nonprofit_id), 1, 8) || '-' ||
      substr(md5(nonprofit_id), 9, 4) || '-' ||
      substr(md5(nonprofit_id), 13, 4) || '-' ||
      substr(md5(nonprofit_id), 17, 4) || '-' ||
      substr(md5(nonprofit_id), 21, 12)
    )::uuid
  ) STORED,
  event_id          uuid REFERENCES public.nonprofit_events(id) ON DELETE SET NULL,
  title             text NOT NULL CHECK (length(btrim(title)) > 0),
  fair_market_value numeric(12, 2) NOT NULL DEFAULT 0 CHECK (fair_market_value >= 0),
  starting_bid      numeric(12, 2) NOT NULL DEFAULT 0 CHECK (starting_bid >= 0),
  current_bid       numeric(12, 2) NOT NULL DEFAULT 0 CHECK (current_bid >= 0),
  bid_count         integer NOT NULL DEFAULT 0 CHECK (bid_count >= 0),
  donor_name        text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Active', 'Sold')),
  image_url         text NOT NULL DEFAULT '',
  purchaser         text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);

CREATE INDEX IF NOT EXISTS idx_event_auction_items_nonprofit
  ON public.event_auction_items(nonprofit_id, created_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_event_auction_items_event
  ON public.event_auction_items(event_id)
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.touch_event_auction_items_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_touch_event_auction_items_updated_at ON public.event_auction_items;
CREATE TRIGGER tr_touch_event_auction_items_updated_at
BEFORE UPDATE ON public.event_auction_items
FOR EACH ROW
EXECUTE FUNCTION public.touch_event_auction_items_updated_at();

CREATE OR REPLACE FUNCTION public.validate_event_auction_item_tenant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.event_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.nonprofit_events event
    WHERE event.id = NEW.event_id
      AND event.nonprofit_id = NEW.nonprofit_id
  ) THEN
    RAISE EXCEPTION 'auction item event must belong to its nonprofit';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_validate_event_auction_item_tenant ON public.event_auction_items;
CREATE TRIGGER tr_validate_event_auction_item_tenant
BEFORE INSERT OR UPDATE ON public.event_auction_items
FOR EACH ROW
EXECUTE FUNCTION public.validate_event_auction_item_tenant();

ALTER TABLE public.event_auction_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auction catalog select"
  ON public.event_auction_items
  FOR SELECT
  USING (_internal.is_member_of_tenant(nonprofit_id));

CREATE POLICY "Auction catalog insert"
  ON public.event_auction_items
  FOR INSERT
  WITH CHECK (
    _internal.is_member_of_tenant(nonprofit_id)
  );

CREATE POLICY "Auction catalog update"
  ON public.event_auction_items
  FOR UPDATE
  USING (_internal.is_member_of_tenant(nonprofit_id))
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id));

CREATE POLICY "Auction catalog delete"
  ON public.event_auction_items
  FOR DELETE
  USING (_internal.is_member_of_tenant(nonprofit_id));

COMMENT ON TABLE public.event_auction_items IS
  'Private nonprofit auction catalog items, optionally linked to an event. This table does not expose public bidding.';

