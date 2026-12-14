-- 20260805141448_event_financial_closeout.sql
--
-- Close-out: the event's own numbers, derived from what actually happened.
--
-- WHY. nonprofit_events has carried budget, actual_revenue and actual_expense
-- since the table was created and NOTHING HAS EVER WRITTEN the last two. They
-- read 0 on every event, which is not "we raised nothing", it is "nobody ever
-- computed it". An organizer planning next year's gala has the budget they set
-- and no record of what the last one did.
--
-- DERIVED, NOT TYPED. Revenue is summed from completed ticket rows, so it
-- cannot drift from the tickets it is made of. Expense stays MANUAL: invoices,
-- venue and catering do not exist in this database, and a computed 0 would be a
-- confident lie where a NULL is an honest gap. The close-out therefore writes
-- revenue and leaves expense alone unless the caller supplies one.
--
-- COST PER DOLLAR RAISED is the number that makes the rest useful, and it is
-- only meaningful once an expense is recorded, so it returns NULL rather than
-- infinity or zero when there is none.
--
-- Additive: one column, two functions. No existing value is overwritten by
-- anything other than a recomputation of itself.

-- When the numbers were last derived. Without it, actual_revenue = 0 is
-- ambiguous between "closed out, raised nothing" and "never closed out".
ALTER TABLE public.nonprofit_events
  ADD COLUMN IF NOT EXISTS closed_out_at timestamptz;

COMMENT ON COLUMN public.nonprofit_events.closed_out_at IS
  'When close_out_event last derived this event financials. NULL means never closed out, which is what actual_revenue = 0 used to be indistinguishable from.';

/**
 * What an event actually took, from the ticket rows themselves.
 *
 * Counts only completed payments: pending holds a seat but is not money, and
 * refunded money left again. Returns 0 for an event that sold nothing, which is
 * a real answer, as opposed to the NULL that means nobody asked.
 */
CREATE OR REPLACE FUNCTION public.event_ticket_revenue(p_event_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(SUM(t.total_charged), 0)::numeric
  FROM public.event_tickets t
  WHERE t.event_id = p_event_id
    AND t.payment_status = 'completed';
$$;

COMMENT ON FUNCTION public.event_ticket_revenue(uuid) IS
  'Money actually taken for an event: completed ticket rows only. Pending is a held seat, not money; refunded left again.';

/**
 * Close an event out.
 *
 * Writes derived revenue, records an expense only if one is given, and stamps
 * closed_out_at. Re-runnable: the numbers are derived, so running it again
 * after a late refund corrects them rather than double counting.
 *
 * Returns the closed-out figures so a caller can show them without a second
 * read, including cost per dollar raised, which is NULL until an expense
 * exists.
 */
CREATE OR REPLACE FUNCTION public.close_out_event(
  p_event_id uuid,
  p_actual_expense numeric DEFAULT NULL
)
RETURNS TABLE (
  revenue numeric,
  expense numeric,
  net numeric,
  cost_per_dollar_raised numeric,
  budget numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event   public.nonprofit_events%ROWTYPE;
  v_revenue numeric;
  v_expense numeric;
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

  IF p_actual_expense IS NOT NULL AND p_actual_expense < 0 THEN
    RAISE EXCEPTION 'Expense cannot be negative' USING ERRCODE = 'check_violation';
  END IF;

  v_revenue := public.event_ticket_revenue(p_event_id);
  -- An expense that was not supplied keeps whatever was recorded before, so
  -- re-running close-out to pick up a refund does not erase a figure somebody
  -- entered by hand.
  v_expense := COALESCE(p_actual_expense, v_event.actual_expense);

  UPDATE public.nonprofit_events
  SET actual_revenue = v_revenue,
      actual_expense = v_expense,
      closed_out_at  = now()
  WHERE id = p_event_id;

  RETURN QUERY SELECT
    v_revenue,
    v_expense,
    v_revenue - COALESCE(v_expense, 0),
    -- NULL, not infinity and not zero: without an expense the ratio has no
    -- meaning, and a 0 here would read as "this event cost nothing to run".
    CASE WHEN v_expense IS NULL OR v_expense = 0 OR v_revenue = 0
         THEN NULL
         ELSE ROUND(v_expense / v_revenue, 4)
    END,
    v_event.budget;
END;
$$;

COMMENT ON FUNCTION public.close_out_event(uuid, numeric) IS
  'Derives actual_revenue from completed tickets, records a supplied expense (or keeps the existing one), stamps closed_out_at. Re-runnable. Org members only. cost_per_dollar_raised is NULL until an expense exists.';

REVOKE ALL ON FUNCTION public.close_out_event(uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.close_out_event(uuid, numeric) TO authenticated;
