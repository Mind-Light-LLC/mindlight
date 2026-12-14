-- 20260805141446_event_timezone.sql
--
-- An event knows what time zone it happens in.
--
-- WHY. `event_date` is `timestamptz`, which fixes the INSTANT correctly but
-- says nothing about the wall-clock time at the venue. Everything downstream
-- then renders it in whatever zone the reader's browser is in, so a 6pm gala in
-- Los Angeles reads as 9pm to a supporter in New York and the invitation is
-- wrong for them. The organizer's own zone is not a substitute either: a
-- national with staff in three zones has no single "our" time.
--
-- It also blocks reminders. "The morning of" is a local-day concept, and
-- without the venue's zone there is no way to compute 8am on the day of an
-- event that is stored as an instant.
--
-- IANA names, not offsets, because an offset is wrong twice a year. Validated
-- against pg_timezone_names so a typo cannot be stored and then silently fail
-- at render time.
--
-- Additive: one column, one CHECK, one backfill of a safe default.

ALTER TABLE public.nonprofit_events
  ADD COLUMN IF NOT EXISTS timezone text;

-- A stored zone must be one Postgres can actually resolve. Without this a typo
-- like 'America/Los_Angelas' is accepted and every later AT TIME ZONE throws,
-- at render time, in front of a guest.
--
-- A TRIGGER rather than a CHECK: validating means looking the name up in
-- pg_timezone_names, a CHECK may not contain a subquery, and the lookup is not
-- IMMUTABLE anyway (the zone database is updated). This fires only when the
-- column actually changes, so it costs nothing on ordinary event edits.
CREATE OR REPLACE FUNCTION public.validate_event_timezone()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.timezone IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = NEW.timezone)
  THEN
    RAISE EXCEPTION 'Unknown time zone: %. Use an IANA name such as America/Los_Angeles.', NEW.timezone
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_validate_event_timezone ON public.nonprofit_events;
CREATE TRIGGER tr_validate_event_timezone
BEFORE INSERT OR UPDATE OF timezone ON public.nonprofit_events
FOR EACH ROW
EXECUTE FUNCTION public.validate_event_timezone();

COMMENT ON COLUMN public.nonprofit_events.timezone IS
  'IANA zone of the VENUE (e.g. America/Los_Angeles), not the organizer. Names not offsets, because an offset is wrong twice a year. NULL means unknown; readers fall back to UTC and should say so rather than guessing.';

/**
 * The event's wall-clock time at its venue.
 *
 * One definition, so the invite, the reminder and the workspace cannot disagree
 * about what time an event starts. Falls back to UTC rather than to the
 * caller's zone: a wrong-but-consistent answer is debuggable, one that changes
 * per reader is not.
 */
CREATE OR REPLACE FUNCTION public.event_local_time(p_event_id uuid)
RETURNS timestamp
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT e.event_date AT TIME ZONE COALESCE(e.timezone, 'UTC')
  FROM public.nonprofit_events e
  WHERE e.id = p_event_id;
$$;

COMMENT ON FUNCTION public.event_local_time(uuid) IS
  'Wall-clock start time at the venue. Falls back to UTC when timezone is NULL.';
