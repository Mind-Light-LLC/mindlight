-- Restore premium event ticketing schema to the active migration chain.
--
-- Drift check (2026-06-22):
--   Order-level ticketing was introduced only in
--   migrations_archive_20260422/20260331170000_premium_event_ticketing_v1.sql,
--   which is excluded from the active chain. The squashed baseline
--   (00000000000000_baseline.sql) contains event_tickets but NOT
--   event_ticket_orders, and the baseline event_tickets lacks the order-level
--   columns the live stripe-api code reads/writes (order_id, seat_index,
--   stripe_checkout_session_id, wallet_pass_url, wallet_status, qr_value).
--   Result: on any environment built from the active chain, a paid-ticket
--   purchase takes money at Stripe but recordTicketPayment
--   (supabase/functions/stripe-api/index.ts) throws on the missing
--   table/columns, the webhook 500s, and the buyer never gets a ticket.
--
--   This migration recreates the forward-operational schema only. It omits the
--   archive migration's one-time legacy data backfill on purpose. Every
--   statement is idempotent (create / add ... if not exists), so it is a no-op
--   on an environment that already has the schema.
--
--   NOTE: this touches payment tables. Run `npm run migrations:drift` against
--   the linked project and review before merge to confirm prod's true state
--   (especially before the unique payment-intent index below).

-- 1) Order-level ticket accounting table.
CREATE TABLE IF NOT EXISTS public.event_ticket_orders (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    event_id UUID REFERENCES public.nonprofit_events(id) ON DELETE CASCADE NOT NULL,
    nonprofit_id TEXT REFERENCES public.nonprofits(id) ON DELETE CASCADE NOT NULL,
    buyer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    buyer_email TEXT,
    buyer_name TEXT,
    quantity INT DEFAULT 1 NOT NULL CHECK (quantity > 0),
    currency TEXT DEFAULT 'usd' NOT NULL,
    unit_price DECIMAL(10, 2) DEFAULT 0 NOT NULL,
    gross_amount DECIMAL(10, 2) DEFAULT 0 NOT NULL,
    platform_fee_percent DECIMAL(6, 4) DEFAULT 0.0250 NOT NULL,
    platform_fee_amount DECIMAL(10, 2) DEFAULT 0 NOT NULL,
    stripe_fee_amount DECIMAL(10, 2) DEFAULT 0 NOT NULL,
    seller_payout_amount DECIMAL(10, 2) DEFAULT 0 NOT NULL,
    payment_status TEXT DEFAULT 'pending' NOT NULL
      CHECK (payment_status IN ('pending', 'processing', 'completed', 'failed', 'refunded', 'cancelled')),
    refund_status TEXT,
    stripe_checkout_session_id TEXT,
    stripe_payment_intent_id TEXT,
    stripe_charge_id TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.event_ticket_orders ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_event_ticket_orders_buyer
  ON public.event_ticket_orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_event_ticket_orders_event
  ON public.event_ticket_orders(event_id);
CREATE INDEX IF NOT EXISTS idx_event_ticket_orders_session
  ON public.event_ticket_orders(stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

-- Unique (not merely indexed) on the payment intent so a webhook retry or
-- double submit cannot create two orders for one PI (PAY-7). recordTicketPayment
-- relies on a single existing order per PI. Safe on a freshly created (empty)
-- table; if a pre-existing table held duplicate PIs this would fail loudly,
-- which is the correct signal to dedupe first.
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_ticket_orders_pi_unique
  ON public.event_ticket_orders(stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

-- updated_at touch trigger for the orders table.
CREATE OR REPLACE FUNCTION public.touch_event_ticket_orders_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_touch_event_ticket_orders_updated_at ON public.event_ticket_orders;
CREATE TRIGGER tr_touch_event_ticket_orders_updated_at
BEFORE UPDATE ON public.event_ticket_orders
FOR EACH ROW
EXECUTE FUNCTION public.touch_event_ticket_orders_updated_at();

-- 2) Order-level columns on event_tickets that the current code requires.
ALTER TABLE public.event_tickets
  ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES public.event_ticket_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS seat_index INT DEFAULT 1,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT,
  ADD COLUMN IF NOT EXISTS wallet_pass_url TEXT,
  ADD COLUMN IF NOT EXISTS wallet_status TEXT DEFAULT 'pending'
    CHECK (wallet_status IN ('pending', 'ready', 'unavailable')),
  ADD COLUMN IF NOT EXISTS qr_value TEXT;

CREATE INDEX IF NOT EXISTS idx_event_tickets_order_id
  ON public.event_tickets(order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_tickets_order_seat
  ON public.event_tickets(order_id, seat_index)
  WHERE order_id IS NOT NULL;

-- 3) RLS: reads for the buyer and for the owning org team / owner / platform
-- admins. Writes are service-role only (stripe-api), so there is no
-- INSERT / UPDATE / DELETE policy.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'event_ticket_orders'
      AND policyname = 'Buyers can view ticket orders'
  ) THEN
    CREATE POLICY "Buyers can view ticket orders"
      ON public.event_ticket_orders
      FOR SELECT
      USING (buyer_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'event_ticket_orders'
      AND policyname = 'Event teams can view ticket orders'
  ) THEN
    CREATE POLICY "Event teams can view ticket orders"
      ON public.event_ticket_orders
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = event_ticket_orders.nonprofit_id
            AND nt.profile_id = auth.uid()
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = event_ticket_orders.nonprofit_id
            AND n.owner_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND COALESCE(p.user_type, p.role) IN ('platform_admin', 'admin')
        )
      );
  END IF;
END $$;
