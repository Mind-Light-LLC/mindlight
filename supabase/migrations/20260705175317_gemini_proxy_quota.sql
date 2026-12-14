-- Per-user quota for the Vercel /api/gemini proxy.
--
-- The proxy authenticates the caller but imposed no per-user credit, so any
-- signed-in free account could run unbounded spend on the org Gemini key
-- (denial of wallet). This RPC is the server-side gate: it derives the caller
-- from auth.uid() (never from a client-supplied identifier), applies a
-- per-minute burst window and a per-day budget per action, and is the only
-- rate-limit function granted to the authenticated role. The Vercel proxy
-- calls it over PostgREST with the caller's own JWT before every model call.
--
-- Limits are deliberately generous for real product use and tight against
-- abuse; tune here, not in the proxy.

CREATE OR REPLACE FUNCTION public.claim_gemini_proxy_credit(p_action text DEFAULT 'generateContent')
RETURNS TABLE(allowed boolean, remaining integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  v_minute_limit integer;
  v_daily_limit integer;
BEGIN
  IF uid IS NULL THEN
    RETURN QUERY SELECT false, 0, now();
    RETURN;
  END IF;

  IF p_action = 'embedContent' THEN
    v_minute_limit := 60;
    v_daily_limit := 1500;
  ELSIF p_action = 'generateContent' THEN
    v_minute_limit := 15;
    v_daily_limit := 300;
  ELSE
    -- Unknown action: deny rather than mint an unmetered lane.
    RETURN QUERY SELECT false, 0, now();
    RETURN;
  END IF;

  RETURN QUERY
    SELECT m.allowed AND d.allowed,
           LEAST(m.remaining, d.remaining),
           GREATEST(m.reset_at, d.reset_at)
    FROM public.check_and_increment_rate_limit(
           'user:' || uid::text, 'gemini-proxy:' || p_action || ':1m', v_minute_limit, 60) m,
         public.check_and_increment_rate_limit(
           'user:' || uid::text, 'gemini-proxy:' || p_action || ':1d', v_daily_limit, 86400) d;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_gemini_proxy_credit(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_gemini_proxy_credit(text) TO authenticated, service_role;
