-- 20260805051710_event_waitlist.sql
--
-- Waitlist: a full event captures demand instead of turning it away.
--
-- WHY. `nonprofit_events.waitlist_enabled` has been a column with no logic
-- behind it since the table was created. A full event simply refused the guest,
-- so the organizer learned nothing about how much demand they actually had and
-- the guest had no reason to come back. The composer briefly told organizers the
-- cap "sets the waitlist trigger", which was untrue and was corrected in the UI
-- on 2026-08-04; this makes the original claim real instead.
--
-- SURGICAL, NOT A REPLACEMENT. `rsvp_as_guest` was hardened after it shipped:
-- 20260805100000_bound_anonymous_write_surfaces added `rsvp_guest_rate_ok`
-- burst / per-event / per-email bounds. This re-declares the function, so it
-- carries ALL of that forward verbatim and changes exactly one branch: the
-- capacity refusal becomes a waitlist enrolment. Written against the LIVE
-- definition read via pg_get_functiondef, not against the copy in this repo,
-- because the repo copy predates the hardening.
--
-- Additive: one CHECK widened, one index, two functions.

-- 1) A waitlisted RSVP is a real status, not a metadata flag, so every existing
--    count that excludes 'cancelled' keeps working and none of them silently
--    starts counting people who do not have a seat.
ALTER TABLE public.event_rsvps DROP CONSTRAINT IF EXISTS event_rsvps_status_check;
ALTER TABLE public.event_rsvps
  ADD CONSTRAINT event_rsvps_status_check
  CHECK (status = ANY (ARRAY['committed', 'attending', 'checked_in', 'cancelled', 'waitlisted']));

COMMENT ON COLUMN public.event_rsvps.status IS
  'committed / attending / checked_in hold a seat. cancelled released one. waitlisted never had one: it is captured demand and is excluded from every capacity count.';

-- Queue position is arrival order, which created_at already records.
CREATE INDEX IF NOT EXISTS idx_event_rsvps_waitlist
  ON public.event_rsvps(event_id, created_at)
  WHERE status = 'waitlisted';

-- 2) ONE definition of "a seat is taken", used by both the RSVP path and the
--    promotion path, so they cannot disagree about whether a seat is free.
CREATE OR REPLACE FUNCTION public.event_seats_taken(p_event_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT count(*)::integer
  FROM public.event_rsvps
  WHERE event_id = p_event_id
    AND status NOT IN ('cancelled', 'waitlisted');
$$;

COMMENT ON FUNCTION public.event_seats_taken(uuid) IS
  'Seats an event currently holds. Excludes cancelled (released one) and waitlisted (never had one).';

-- 3) Promotion. ORG-SIDE ONLY: deciding who gets a seat is not something an
--    anonymous caller may trigger, and certainly not for themselves.
CREATE OR REPLACE FUNCTION public.promote_event_waitlist(
  p_event_id uuid,
  p_limit integer DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event    public.nonprofit_events%ROWTYPE;
  v_free     integer;
  v_promoted integer := 0;
BEGIN
  SELECT * INTO v_event FROM public.nonprofit_events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id = v_event.nonprofit_id
      AND nt.profile_id = (SELECT auth.uid())
      AND nt.status = 'active'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.nonprofits n
    WHERE n.id = v_event.nonprofit_id
      AND n.owner_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'You do not have access to this event'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- An uncapped event has nothing to promote INTO, because nobody should have
  -- been waitlisted in the first place. Honour an explicit limit so a stray
  -- queue on an uncapped event can still be drained.
  IF v_event.max_capacity IS NULL THEN
    v_free := COALESCE(p_limit, 0);
  ELSE
    v_free := v_event.max_capacity - public.event_seats_taken(p_event_id);
    IF p_limit IS NOT NULL THEN
      v_free := LEAST(v_free, p_limit);
    END IF;
  END IF;

  IF v_free <= 0 THEN
    RETURN 0;
  END IF;

  -- Longest-waiting first. SKIP LOCKED so two concurrent promotions cannot hand
  -- the same seat to two people.
  WITH next_up AS (
    SELECT id
    FROM public.event_rsvps
    WHERE event_id = p_event_id AND status = 'waitlisted'
    ORDER BY created_at
    LIMIT v_free
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.event_rsvps r
  SET status = 'committed',
      metadata = COALESCE(r.metadata, '{}'::jsonb)
                 || jsonb_build_object('promoted_from_waitlist_at', now())
  FROM next_up
  WHERE r.id = next_up.id;

  GET DIAGNOSTICS v_promoted = ROW_COUNT;
  RETURN v_promoted;
END;
$$;

COMMENT ON FUNCTION public.promote_event_waitlist(uuid, integer) IS
  'Promotes longest-waiting waitlisted RSVPs into seats, bounded by remaining capacity. Org members only. Returns how many were promoted.';

REVOKE ALL ON FUNCTION public.promote_event_waitlist(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.promote_event_waitlist(uuid, integer) TO authenticated;

-- 4) The guest path enrols instead of refusing, when the organizer asked for a
--    waitlist. Everything else is carried forward UNCHANGED from the live
--    definition, including the three rate bounds a peer added.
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
  -- Set when the event is full and takes a waitlist; decides the status below.
  v_status  text := 'committed';
BEGIN
  IF v_email IS NULL OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A valid email is required to RSVP'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_event FROM public.nonprofit_events WHERE id = p_event_id;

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

  -- Already here? Hand back the same row, seat or waitlist place alike.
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
    v_taken := public.event_seats_taken(p_event_id);

    IF v_taken >= v_event.max_capacity THEN
      -- CHANGED: a full event with a waitlist takes the guest rather than
      -- turning them away. Without one it still refuses, because silently
      -- recording somebody who will never be admitted is worse than a refusal.
      IF COALESCE(v_event.waitlist_enabled, false) THEN
        v_status := 'waitlisted';
      ELSE
        RAISE EXCEPTION 'This event is full'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  -- ======================= ABUSE BOUND ====================================
  -- Carried forward verbatim from 20260805100000. The last gate before a row of
  -- PII exists: a denial RAISEs, the transaction aborts, and the increment rolls
  -- back with it, so the counters count committed rows rather than attempts.
  -- A waitlist enrolment is still a row of PII, so it is bounded identically.
  IF NOT public.rsvp_guest_rate_ok(
       'event:' || p_event_id::text, 'GUEST-RSVP:event-burst', 100, 60) THEN
    RAISE EXCEPTION 'Too many people are RSVPing to this event right now. Please try again in a minute.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.rsvp_guest_rate_ok(
       'event:' || p_event_id::text, 'GUEST-RSVP:event-hour', 600, 3600) THEN
    RAISE EXCEPTION 'This event has taken an unusual number of RSVPs in the past hour and is pausing new ones. Please try again later.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.rsvp_guest_rate_ok(
       'email:' || v_email, 'GUEST-RSVP:email-hour', 10, 3600) THEN
    RAISE EXCEPTION 'This email address has RSVPed to too many events recently. Please try again later.'
      USING ERRCODE = 'check_violation';
  END IF;
  -- ===================== end ABUSE BOUND ==================================

  INSERT INTO public.event_rsvps
    (event_id, nonprofit_id, profile_id, status, guest_name, guest_email,
     guest_phone, metadata)
  VALUES
    (p_event_id, v_event.nonprofit_id, NULL, v_status,
     NULLIF(btrim(p_guest_name), ''), v_email,
     NULLIF(btrim(p_guest_phone), ''),
     jsonb_build_object('source', 'guest_rsvp', 'rsvped_at', now()))
  RETURNING id INTO v_rsvp_id;

  RETURN v_rsvp_id;
END;
$$;

COMMENT ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) IS
  'The only anonymous write path into event_rsvps. Forces profile_id NULL, refuses non-public / unpublished / past / closed events, enrols on the waitlist when full and the organizer enabled one, rate-bounded per event and per address, idempotent per email.';

REVOKE ALL ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rsvp_as_guest(uuid, text, text, text) TO anon, authenticated;
