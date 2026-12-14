-- Revoke browser-role EXECUTE on the three quota functions the dollar meter
-- recreated (20260901150115_phil_dollar_cost_meter.sql).
--
-- WHY THIS EXISTS. That migration dropped and recreated claim_agent_credit,
-- record_nonprofit_ai_token_usage and resolve_nonprofit_phil_quota_params, and
-- closed with REVOKE ... FROM PUBLIC plus a GRANT to service_role. On this
-- database that revoke is insufficient: pg_default_acl grants EXECUTE on every
-- new public function to anon and authenticated DIRECTLY, not via PUBLIC, so
-- the recreated functions came back reachable by both browser roles. Two of
-- them are SECURITY DEFINER, and the live security posture probe correctly
-- reported SEC-02 regressing 0 to 2 and refused the 2026-09-01 land.
--
-- The only caller is supabase/functions/_shared/claimAgentCredit.ts under the
-- service role. No src/ code calls any of the three via rpc (verified by grep
-- at the time of the incident, and the pre-meter baseline of SEC-02 = 0 says
-- the browser roles never held a working grant on the old signatures either).
--
-- APPLIED TO PROD BY HAND 2026-09-01 during the land, then verified by object
-- (proacl shows postgres and service_role only, posture back to 0/0/4). This
-- file exists so the repo carries what prod already has; re-applying it is a
-- no-op by construction.

REVOKE EXECUTE ON FUNCTION public.claim_agent_credit(text, uuid, text, text)
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.resolve_nonprofit_phil_quota_params(
  text, timestamp with time zone, jsonb
) FROM PUBLIC, anon, authenticated;
