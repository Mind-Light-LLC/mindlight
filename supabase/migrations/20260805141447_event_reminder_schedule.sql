-- 20260805141447_event_reminder_schedule.sql
--
-- The reminder LADDER: what should be sent about an event, and when.
--
-- WHAT THIS IS AND IS NOT. This builds the schedule and the derivation. It does
-- NOT send anything, and there is deliberately no cron here. Rows are created
-- and marked due; nothing drains them yet.
--
-- That split is on purpose. This repo already has an alert drain that has never
-- delivered a single message: 12 alerts raised since 2026-07-21, 0 dispatched,
-- and nothing surfaced it because the raising half looked healthy. Wiring half a
-- dispatcher here would reproduce exactly that, so sending is a separate unit of
-- work that must prove delivery before anything claims reminders work. Until
-- then event_reminders_due() is the honest answer to "what is owed", and
-- sent_at stays NULL on every row.
--
-- WHY LOCAL TIME MATTERS. "The morning of" is a wall-clock concept at the venue.
-- Offsets are computed from nonprofit_events.timezone (20260805141446), so a 6pm
-- Los Angeles gala reminds at 8am Los Angeles time, not 8am UTC which is the
-- previous afternoon there.
--
-- Additive: one table, RLS on, three functions.

CREATE TABLE IF NOT EXISTS public.event_reminders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,

  event_id      uuid NOT NULL REFERENCES public.nonprofit_events(id) ON DELETE CASCADE,
  nonprofit_id  text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id     text,

  -- Which rung. Named rather than numbered so changing the schedule does not
  -- silently re-point existing rows at a different message.
  kind          text NOT NULL CHECK (kind = ANY (ARRAY[
                  'save_the_date', 'week_before', 'day_before', 'morning_of', 'thank_you'
                ])),

  due_at        timestamptz NOT NULL,

  -- Delivery record. NULL sent_at means owed. attempts and last_error exist from
  -- the start so a failing drain is visible in the data, which is precisely what
  -- the alert drain lacked.
  sent_at       timestamptz,
  attempts      integer NOT NULL DEFAULT 0,
  last_error    text,
  channel       text CHECK (channel IS NULL OR channel = ANY (ARRAY['email', 'sms'])),

  CONSTRAINT event_reminders_sent_has_channel
    CHECK (sent_at IS NULL OR channel IS NOT NULL)
);

-- One row per rung per event: re-deriving must not duplicate what is already
-- owed or already done.
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_reminders_event_kind
  ON public.event_reminders(event_id, kind)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_event_reminders_due
  ON public.event_reminders(due_at)
  WHERE sent_at IS NULL AND deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.touch_event_reminders_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_touch_event_reminders_updated_at ON public.event_reminders;
CREATE TRIGGER tr_touch_event_reminders_updated_at
BEFORE UPDATE ON public.event_reminders
FOR EACH ROW EXECUTE FUNCTION public.touch_event_reminders_updated_at();

ALTER TABLE public.event_reminders ENABLE ROW LEVEL SECURITY;

-- Reads for the owning org. No anon policy and no write policy: the schedule is
-- derived by the function below and would be drained by a service-role worker,
-- so the browser never writes here.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='event_reminders'
      AND policyname='Event teams can view reminders'
  ) THEN
    CREATE POLICY "Event teams can view reminders"
      ON public.event_reminders FOR SELECT
      USING (
        EXISTS (SELECT 1 FROM public.nonprofit_team nt
                WHERE nt.nonprofit_id = event_reminders.nonprofit_id
                  AND nt.profile_id = (SELECT auth.uid()) AND nt.status='active')
        OR EXISTS (SELECT 1 FROM public.nonprofits n
                   WHERE n.id = event_reminders.nonprofit_id
                     AND n.owner_id = (SELECT auth.uid()))
      );
  END IF;
END $$;

COMMENT ON TABLE public.event_reminders IS
  'The reminder ladder for an event: which message is owed and when. NOTHING SENDS from this table yet, there is no drain. sent_at NULL means owed. Populated by schedule_event_reminders().';

-- The ladder, as offsets from the event start. One readable table rather than
-- literals buried in the scheduler, so a caller can show an organizer exactly
-- what will go out. thank_you is deliberately AFTER the event: close-out is a
-- rung of the same ladder, not a separate system.
CREATE OR REPLACE FUNCTION public.event_reminder_ladder()
RETURNS TABLE (kind text, offset_from_start interval)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  VALUES
    ('save_the_date'::text, interval '-30 days'),
    ('week_before',         interval '-7 days'),
    ('day_before',          interval '-1 day'),
    ('morning_of',          interval '0'),
    ('thank_you',           interval '+1 day')
$$;

COMMENT ON FUNCTION public.event_reminder_ladder() IS
  'The reminder rungs and their offsets from the event start. morning_of carries a zero offset because it is anchored to 8am on the local DAY by schedule_event_reminders, not to the start time.';

-- Materialize the ladder for one event.
--
-- Idempotent: re-running after a reschedule moves the UNSENT rungs and leaves
-- sent ones alone, because a reminder that already went out cannot be un-sent by
-- changing a date. Rungs already past are not created at all: a save-the-date
-- due three weeks ago would either fire immediately in a burst or sit owed
-- forever, and neither is a reminder.
CREATE OR REPLACE FUNCTION public.schedule_event_reminders(p_event_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event     public.nonprofit_events%ROWTYPE;
  v_zone      text;
  v_local     timestamp;
  v_due       timestamptz;
  v_rung      record;
  v_scheduled integer := 0;
BEGIN
  SELECT * INTO v_event FROM public.nonprofit_events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id = v_event.nonprofit_id
      AND nt.profile_id = (SELECT auth.uid()) AND nt.status = 'active'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.nonprofits n
    WHERE n.id = v_event.nonprofit_id AND n.owner_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'You do not have access to this event'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_zone  := COALESCE(v_event.timezone, 'UTC');
  v_local := v_event.event_date AT TIME ZONE v_zone;

  FOR v_rung IN SELECT * FROM public.event_reminder_ladder() LOOP
    IF v_rung.kind = 'morning_of' THEN
      -- 8am on the event's local DAY, whatever hour it starts. Anchoring to the
      -- start time would send at 8am only for evening events and at 2am for a
      -- 10am one.
      v_due := (date_trunc('day', v_local) + interval '8 hours') AT TIME ZONE v_zone;
    ELSE
      v_due := (v_local + v_rung.offset_from_start) AT TIME ZONE v_zone;
    END IF;

    CONTINUE WHEN v_due <= now();

    INSERT INTO public.event_reminders (event_id, nonprofit_id, kind, due_at)
    VALUES (p_event_id, v_event.nonprofit_id, v_rung.kind, v_due)
    ON CONFLICT (event_id, kind) WHERE deleted_at IS NULL
    DO UPDATE SET due_at = EXCLUDED.due_at
      WHERE public.event_reminders.sent_at IS NULL;

    v_scheduled := v_scheduled + 1;
  END LOOP;

  RETURN v_scheduled;
END;
$$;

COMMENT ON FUNCTION public.schedule_event_reminders(uuid) IS
  'Materializes the reminder ladder for one event in its LOCAL zone. Idempotent; moves unsent rungs on reschedule, never sent ones; skips rungs already past. Org members only. Returns the count scheduled.';

REVOKE ALL ON FUNCTION public.schedule_event_reminders(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.schedule_event_reminders(uuid) TO authenticated;

-- What is owed right now: the query a drain would run. It exists before the
-- drain does, so "is the ladder correct" can be answered independently of "does
-- sending work". That separation is what the alert drain never had.
CREATE OR REPLACE FUNCTION public.event_reminders_due(p_limit integer DEFAULT 100)
RETURNS TABLE (
  id uuid, event_id uuid, nonprofit_id text, kind text, due_at timestamptz, attempts integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT r.id, r.event_id, r.nonprofit_id, r.kind, r.due_at, r.attempts
  FROM public.event_reminders r
  WHERE r.sent_at IS NULL
    AND r.deleted_at IS NULL
    AND r.due_at <= now()
  ORDER BY r.due_at
  LIMIT GREATEST(p_limit, 0);
$$;

COMMENT ON FUNCTION public.event_reminders_due(integer) IS
  'Reminders past due and not yet sent, oldest first. SECURITY INVOKER so RLS scopes it to the caller org. NO DRAIN CONSUMES THIS YET.';
