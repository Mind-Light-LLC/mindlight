-- 20260805051709_ticket_code_crypto_and_provenance.sql
--
-- Ticket codes become unguessable, and a ticket records how it reached its
-- holder and how it was redeemed.
--
-- WHAT WAS ACTUALLY WRONG, having read the live definition rather than assuming.
-- `generate_ticket_code()` builds MLF- plus 8 characters from a 32-symbol
-- alphabet, which is a 2^40 space and would be fine, except it draws them from
-- `random()`. Postgres `random()` is a seeded PRNG, not a CSPRNG: its stream is
-- reproducible, so codes issued in sequence are correlated rather than
-- independent. The door check is a live database lookup, so a forged code only
-- admits somebody if it collides with a real one, and the practical risk is
-- prediction from observed codes rather than brute force. `gen_random_bytes`
-- from pgcrypto (already installed, verified) removes that property for the
-- cost of one function body.
--
-- WHAT IS DELIBERATELY NOT HERE, correcting an earlier plan of my own. An
-- earlier write-up of this workspace said the QR should carry an HMAC-signed
-- payload because "a ticket id in a QR is a bearer secret". That was wrong about
-- this design. The QR is not a capability: `event-checkin` resolves the code
-- against live rows and re-reads payment and check-in state on every scan, so a
-- refunded or already-scanned ticket is refused no matter what the code says.
-- Signing a value that is verified by lookup adds a key to rotate and protects
-- nothing this system does not already check. The unguessability of the code is
-- the property that actually matters, and that is what this fixes.
--
-- Additive: one function replaced, two columns, two indexes.

-- 1) Cryptographically random ticket codes.
--
-- Same alphabet, same length, same MLF- prefix, so every code already issued
-- stays valid and the scanner is unchanged. Only the source of randomness moves.
--
-- The alphabet omits I, O, 0 and 1 on purpose: these codes get read aloud at a
-- door and typed in by hand when a phone is dead.
CREATE OR REPLACE FUNCTION public.generate_ticket_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  chars  TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  bytes  BYTEA;
  i      INT;
BEGIN
  -- 8 CSPRNG bytes, one per output character. `& 31` maps a byte onto the
  -- 32-symbol alphabet exactly, so no symbol is more likely than another; an
  -- alphabet whose length was not a power of two would need rejection sampling.
  bytes := extensions.gen_random_bytes(8);
  FOR i IN 0..7 LOOP
    result := result || substr(chars, (get_byte(bytes, i) & 31) + 1, 1);
  END LOOP;
  RETURN 'MLF-' || result;
END;
$$;

COMMENT ON FUNCTION public.generate_ticket_code() IS
  'MLF- plus 8 characters drawn from a CSPRNG (pgcrypto gen_random_bytes), not random(). Same alphabet and length as before, so codes already issued stay valid. The alphabet omits I/O/0/1 because these are read aloud at a door.';

-- 2) Provenance: how the ticket reached its holder, and how it was redeemed.
--
-- Without these the organizer cannot answer either "did the texts work" or "how
-- did this person get in", which are the two questions a door produces.
ALTER TABLE public.event_tickets
  ADD COLUMN IF NOT EXISTS delivery_channel text,
  ADD COLUMN IF NOT EXISTS redeemed_via text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.event_tickets'::regclass
      AND conname = 'event_tickets_delivery_channel_check'
  ) THEN
    ALTER TABLE public.event_tickets
      ADD CONSTRAINT event_tickets_delivery_channel_check
      CHECK (delivery_channel IS NULL OR delivery_channel = ANY (ARRAY[
        'email', 'sms', 'wallet', 'box_office', 'comp', 'transferred'
      ]));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.event_tickets'::regclass
      AND conname = 'event_tickets_redeemed_via_check'
  ) THEN
    ALTER TABLE public.event_tickets
      ADD CONSTRAINT event_tickets_redeemed_via_check
      CHECK (redeemed_via IS NULL OR redeemed_via = ANY (ARRAY[
        'qr_scan', 'name_search', 'sms_reply', 'manual'
      ]));
  END IF;
END $$;

COMMENT ON COLUMN public.event_tickets.delivery_channel IS
  'How the ticket reached its holder: email / sms / wallet / box_office / comp / transferred. NULL means not yet delivered.';
COMMENT ON COLUMN public.event_tickets.redeemed_via IS
  'How the ticket was used at the door: qr_scan / name_search / sms_reply / manual. NULL means not yet redeemed.';

-- Answering "how did people get in for this event" is a per-event question.
CREATE INDEX IF NOT EXISTS idx_event_tickets_redeemed_via
  ON public.event_tickets(event_id, redeemed_via)
  WHERE redeemed_via IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_event_tickets_delivery_channel
  ON public.event_tickets(event_id, delivery_channel)
  WHERE delivery_channel IS NOT NULL;
