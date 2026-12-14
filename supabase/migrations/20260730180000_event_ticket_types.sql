-- Ticket types: general admission, VIP, a table of ten, a sponsorship level.
--
-- WHY. `nonprofit_events` carries a single `ticket_price` plus an early-bird
-- price. That is one product per event, which cannot express the thing most
-- nonprofit galas actually sell: a $150 seat next to a $2,500 table of ten next
-- to a $10,000 sponsorship, each with its own capacity. Table sponsorship is
-- routinely the largest revenue line at these events and there was nowhere to
-- put it.
--
-- FAIR MARKET VALUE IS NOT DECORATION. When a donor pays $150 for a seat at a
-- dinner worth $60, only $90 is tax deductible, and the receipt is required to
-- say so. `fair_market_value` is what the buyer receives in return, and
-- `deductible_amount` is derived from it, so a receipt can state the deductible
-- portion instead of the organizer guessing per event.
--
-- Sold counts are NOT denormalized here. `event_ticket_type_sold()` reads the
-- tickets table behind an index instead, because a stored counter drifts the
-- first time a refund or a manual correction skips the trigger, and at a few
-- hundred tickets per event the read costs nothing.
--
-- Additive and RLS-on. `nonprofit_events.ticket_price` is left in place and
-- keeps working for events that never define a type.

CREATE TABLE IF NOT EXISTS public.event_ticket_types (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  event_id      uuid NOT NULL REFERENCES public.nonprofit_events(id) ON DELETE CASCADE,
  nonprofit_id  text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,

  name          text NOT NULL CHECK (length(btrim(name)) > 0),
  description   text,

  price         numeric(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),

  -- What the buyer receives in return (the dinner, the wine, the round of golf).
  -- Deductible is derived, never typed, and floors at zero: a type priced below
  -- its own fair market value is a discount, not a negative deduction.
  fair_market_value  numeric(10, 2) NOT NULL DEFAULT 0 CHECK (fair_market_value >= 0),
  deductible_amount  numeric(10, 2)
    GENERATED ALWAYS AS (GREATEST(price - fair_market_value, 0)) STORED,

  -- NULL means uncapped, which is the common answer for a free type.
  quantity_total  integer CHECK (quantity_total IS NULL OR quantity_total > 0),

  -- A "Table of 10" is ONE purchase that admits ten people. Without this a
  -- table sale would count as a single head against room capacity.
  seats_per_ticket integer NOT NULL DEFAULT 1 CHECK (seats_per_ticket > 0),

  -- Sales windows are per type, so early-bird stops being an event-level
  -- special case and becomes an ordinary type that closes early.
  sales_start_at  timestamptz,
  sales_end_at    timestamptz,
  CONSTRAINT event_ticket_types_sales_window
    CHECK (sales_start_at IS NULL OR sales_end_at IS NULL OR sales_end_at > sales_start_at),

  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_event_ticket_types_event
  ON public.event_ticket_types(event_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_event_ticket_types_nonprofit
  ON public.event_ticket_types(nonprofit_id);

-- One name per event, so a duplicate "VIP" cannot split a tier's inventory.
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_ticket_types_event_name
  ON public.event_ticket_types(event_id, lower(btrim(name)));

CREATE OR REPLACE FUNCTION public.touch_event_ticket_types_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_touch_event_ticket_types_updated_at ON public.event_ticket_types;
CREATE TRIGGER tr_touch_event_ticket_types_updated_at
BEFORE UPDATE ON public.event_ticket_types
FOR EACH ROW
EXECUTE FUNCTION public.touch_event_ticket_types_updated_at();

-- Link the sale rows to the type they sold.
ALTER TABLE public.event_tickets
  ADD COLUMN IF NOT EXISTS ticket_type_id uuid
    REFERENCES public.event_ticket_types(id) ON DELETE SET NULL;

ALTER TABLE public.event_ticket_orders
  ADD COLUMN IF NOT EXISTS ticket_type_id uuid
    REFERENCES public.event_ticket_types(id) ON DELETE SET NULL;

-- The index the sold-count function reads.
CREATE INDEX IF NOT EXISTS idx_event_tickets_type_status
  ON public.event_tickets(ticket_type_id, payment_status)
  WHERE ticket_type_id IS NOT NULL;

/**
 * Tickets sold against a type. Counts completed and in-flight payments, so two
 * buyers cannot both take the last seat while one of them is still at Stripe.
 * Refunded and cancelled rows release their seat.
 */
CREATE OR REPLACE FUNCTION public.event_ticket_type_sold(p_ticket_type_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(SUM(t.quantity), 0)::integer
  FROM public.event_tickets t
  WHERE t.ticket_type_id = p_ticket_type_id
    AND t.payment_status IN ('pending', 'processing', 'completed');
$$;

COMMENT ON FUNCTION public.event_ticket_type_sold(uuid) IS
  'Seats taken against a ticket type. Counts pending and processing as taken so a checkout in flight holds its seat; refunded and cancelled release it.';

ALTER TABLE public.event_ticket_types ENABLE ROW LEVEL SECURITY;

-- Anyone may READ the active types of an event that is already public and
-- published: that is the price list on the public event page. Everything else
-- about the type stays behind the org policies below.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'event_ticket_types'
      AND policyname = 'Active types on a published event are public'
  ) THEN
    CREATE POLICY "Active types on a published event are public"
      ON public.event_ticket_types
      FOR SELECT
      USING (
        is_active
        AND EXISTS (
          SELECT 1 FROM public.nonprofit_events e
          WHERE e.id = event_ticket_types.event_id
            AND COALESCE(e.is_public, true)
            AND COALESCE(e.is_published, true)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'event_ticket_types'
      AND policyname = 'Event teams manage ticket types'
  ) THEN
    CREATE POLICY "Event teams manage ticket types"
      ON public.event_ticket_types
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = event_ticket_types.nonprofit_id
            AND nt.profile_id = (SELECT auth.uid())
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = event_ticket_types.nonprofit_id
            AND n.owner_id = (SELECT auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = event_ticket_types.nonprofit_id
            AND nt.profile_id = (SELECT auth.uid())
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = event_ticket_types.nonprofit_id
            AND n.owner_id = (SELECT auth.uid())
        )
      );
  END IF;
END $$;

COMMENT ON TABLE public.event_ticket_types IS
  'Priced admission tiers for an event: general admission, VIP, a table of ten, a sponsorship level. Carries its own capacity, sales window, and fair market value so a receipt can state the deductible portion.';
