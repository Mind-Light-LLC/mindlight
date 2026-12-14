-- Guest RSVP: a supporter can say they are coming without creating an account.
--
-- WHY. `event_rsvps.profile_id` was NOT NULL and the only INSERT policy checked
-- `profile_id = auth.uid()`, so RSVP was impossible without a login. For a gala
-- invitation forwarded to someone's phone, forced signup is where the funnel
-- ends. This is the schema half of removing that wall.
--
-- HOW THE ANONYMOUS WRITE IS CONTAINED. There is deliberately NO anon INSERT
-- policy on this table. A table-level anon INSERT would let anyone write any
-- column of any row, including claiming a `profile_id` or back-dating a
-- `status`. Instead there is ONE narrow SECURITY DEFINER function,
-- `public.rsvp_as_guest`, which is the only anonymous path in. It writes a fixed
-- column set, forces `profile_id` to NULL, refuses events that are not public
-- and published, respects capacity, and is idempotent per email. It is a single
-- object to audit, and a single object to REVOKE if it is ever abused.
--
-- WHAT THIS DOES NOT DO. There is no email confirmation and no rate limit, so a
-- determined script can still enter plausible-looking RSVPs for a public event.
-- That is a real limitation and the reason the function records `source` in
-- metadata: the follow-on is a confirmation link plus a per-IP limit at the
-- edge, which needs infrastructure this migration cannot provide.

-- 1) A guest RSVP has no profile.
ALTER TABLE public.event_rsvps
  ALTER COLUMN profile_id DROP NOT NULL;

ALTER TABLE public.event_rsvps
  ADD COLUMN IF NOT EXISTS guest_name  text,
  ADD COLUMN IF NOT EXISTS guest_email text,
  ADD COLUMN IF NOT EXISTS guest_phone text;

-- Every RSVP must identify SOMEBODY. Without this, dropping the NOT NULL above
-- would allow a row that names nobody at all.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.event_rsvps'::regclass
      AND conname = 'event_rsvps_identifies_someone'
  ) THEN
    ALTER TABLE public.event_rsvps
      ADD CONSTRAINT event_rsvps_identifies_someone
      CHECK (profile_id IS NOT NULL OR guest_email IS NOT NULL);
  END IF;
END $$;

-- The existing UNIQUE (event_id, profile_id) still enforces one RSVP per
-- account: Postgres treats NULLs as distinct, so it simply stops applying to
-- guest rows. This partial index is the guest equivalent, case-insensitive
-- because people do not type their own address consistently.
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_rsvps_guest_email
  ON public.event_rsvps(event_id, lower(btrim(guest_email)))
  WHERE profile_id IS NULL AND guest_email IS NOT NULL;

/**
 * The ONLY anonymous way into event_rsvps.
 *
 * Returns the RSVP id. Idempotent: a repeat submission from the same address
 * returns the existing row rather than erroring, because a guest who taps twice
 * on a slow connection should not see a failure.
 *
 * SECURITY DEFINER because anon has no rights on the table at all. Every input
 * is validated here; nothing the caller sends reaches a column unchecked.
 */
CREATE OR REPLACE FUNCTION public.rsvp_as_guest(
  p_event_id uuid,
  p_guest_email text,
  p_guest_name text DEFAULT NULL,
  p_guest_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event   public.nonprofit_events%ROWTYPE;
  v_email   text := lower(btrim(p_guest_email));
  v_rsvp_id uuid;
  v_taken   integer;
BEGIN
  IF v_email IS NULL OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A valid email is required to RSVP'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_event FROM public.nonprofit_events WHERE id = p_event_id;

  -- One message for "no such event" and "not open to the public", so this
  -- function cannot be used to discover which private event ids exist.
  IF NOT FOUND
     OR NOT COALESCE(v_event.is_public, true)
     OR NOT COALESCE(v_event.is_published, true) THEN
    RAISE EXCEPTION 'This event is not open for public RSVP'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_event.event_date < now() THEN
    RAISE EXCEPTION 'This event has already happened'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_event.registration_deadline IS NOT NULL
     AND v_event.registration_deadline < now() THEN
    RAISE EXCEPTION 'Registration for this event has closed'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Already here? Hand back the same row.
  SELECT id INTO v_rsvp_id
  FROM public.event_rsvps
  WHERE event_id = p_event_id
    AND profile_id IS NULL
    AND lower(btrim(guest_email)) = v_email;

  IF FOUND THEN
    RETURN v_rsvp_id;
  END IF;

  -- Capacity is checked only for a genuinely new head, so the idempotent path
  -- above still works for someone who already has a seat at a full event.
  IF v_event.max_capacity IS NOT NULL THEN
    SELECT count(*) INTO v_taken
    FROM public.event_rsvps
    WHERE event_id = p_event_id AND status <> 'cancelled';

    IF v_taken >= v_event.max_capacity THEN
      RAISE EXCEPTION 'This event is full'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  INSERT INTO public.event_rsvps
    (event_id, nonprofit_id, profile_id, status, guest_name, guest_email,
     guest_phone, metadata)
  VALUES
    (p_event_id, v_event.nonprofit_id, NULL, 'committed',
     NULLIF(btrim(p_guest_name), ''), v_email,
     NULLIF(btrim(p_guest_phone), ''),
     jsonb_build_object('source', 'guest_rsvp', 'rsvped_at', now()))
  RETURNING id INTO v_rsvp_id;

  RETURN v_rsvp_id;
END;
$$;

COMMENT ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) IS
  'The only anonymous write path into event_rsvps. Forces profile_id NULL, refuses non-public / unpublished / past / closed / full events, and is idempotent per email. Revoke this to close guest RSVP entirely.';

-- anon and authenticated only. Nothing else, and no table-level anon policy.
REVOKE ALL ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) TO anon, authenticated;

-- The org still reads guest RSVPs through the existing
-- "RSVPs readable by attendee and org" policy, whose
-- `can_access_nonprofit_id(nonprofit_id)` arm covers them. A guest cannot read
-- the table back at all, which is intended: `profile_id = auth.uid()` is never
-- true for a NULL profile_id, so an anonymous caller sees nothing.
