-- Add the "plus" plan tier ($40/mo base paid tier, founder decision 2026-08-24)
-- to the Phil quota resolver: 30 turns/day, 6M tokens/month, ranked between
-- free and pro. Aligned with tier-limits.manifest.json (canonicalTiers now
-- free / plus / pro / verified; aiAgents.rateLimit plus = 30).
--
-- Load-bearing detail: before this migration the resolver's ELSE branch sent
-- every unknown plan string to 'verified' (unlimited daily turns), so selling
-- a 'plus' plan without this branch would have granted $40 buyers the top
-- tier's caps. The explicit branch must ship BEFORE any org carries
-- plan_type = 'plus'.
--
-- Rank shift: free 0, plus 1, pro 2, verified 3 (was free 0, pro 1, verified 2).
-- entitlement_cap_tier in ai_policy now also accepts 'plus'. Free, pro and
-- verified caps are unchanged (15/50/999999 daily; 1.5M/12M/60M monthly), as
-- are all ai_policy override keys and the trial rule (active free trial still
-- resolves to pro-level caps). Signature unchanged, so CREATE OR REPLACE is
-- additive; grants and callers (claim_agent_credit,
-- get_nonprofit_ai_limit_context) are untouched.

CREATE OR REPLACE FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") RETURNS TABLE("max_daily" integer, "effective_tier" "text", "economy_always" boolean, "auto_economy_after" integer, "entitlement_cap_tier" "text", "phil_daily_cap_override" integer, "monthly_token_cap" bigint, "phil_monthly_token_cap_override" bigint)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
DECLARE
  trial_active boolean; base_tier text; cap_t text;
  cap_rank integer; base_rank integer; final_rank integer;
  cap_direct integer; cap_auto integer; econ_flag boolean; monthly_cap_direct bigint;
BEGIN
  trial_active := COALESCE(p_plan, 'free') = 'free' AND p_trial_ends IS NOT NULL AND p_trial_ends > timezone('utc'::text, now());
  IF trial_active THEN base_tier := 'pro';
  ELSIF p_plan IS NULL OR trim(both from p_plan) = '' OR lower(p_plan) = 'free' THEN base_tier := 'free';
  ELSIF lower(p_plan) = 'plus' THEN base_tier := 'plus';
  ELSIF lower(p_plan) = 'pro' THEN base_tier := 'pro';
  ELSE base_tier := 'verified'; END IF;
  base_rank := CASE base_tier WHEN 'free' THEN 0 WHEN 'plus' THEN 1 WHEN 'pro' THEN 2 ELSE 3 END;
  cap_t := lower(trim(both from COALESCE(p_policy->>'entitlement_cap_tier', '')));
  IF cap_t IN ('free','discovery','plus','pro','verified','verified_partner','enterprise','os') THEN
    cap_rank := CASE WHEN cap_t IN ('free','discovery') THEN 0 WHEN cap_t = 'plus' THEN 1 WHEN cap_t = 'pro' THEN 2 ELSE 3 END;
    final_rank := LEAST(base_rank, cap_rank);
  ELSE final_rank := base_rank; cap_t := NULL; END IF;
  effective_tier := CASE final_rank WHEN 0 THEN 'free' WHEN 1 THEN 'plus' WHEN 2 THEN 'pro' ELSE 'verified' END;
  max_daily := CASE final_rank WHEN 0 THEN 15 WHEN 1 THEN 30 WHEN 2 THEN 50 ELSE 999999 END;
  monthly_token_cap := CASE final_rank WHEN 0 THEN 1500000 WHEN 1 THEN 6000000 WHEN 2 THEN 12000000 ELSE 60000000 END;
  cap_direct := NULL;
  IF p_policy ? 'phil_daily_prompt_cap' AND jsonb_typeof(p_policy->'phil_daily_prompt_cap') = 'number' THEN
    cap_direct := (p_policy->>'phil_daily_prompt_cap')::integer;
    IF cap_direct IS NOT NULL AND cap_direct >= 0 THEN max_daily := LEAST(max_daily, cap_direct); END IF;
  END IF;
  monthly_cap_direct := NULL;
  IF p_policy ? 'phil_monthly_token_cap' AND jsonb_typeof(p_policy->'phil_monthly_token_cap') = 'number' THEN
    monthly_cap_direct := (p_policy->>'phil_monthly_token_cap')::bigint;
    IF monthly_cap_direct IS NOT NULL AND monthly_cap_direct >= 0 THEN monthly_token_cap := LEAST(monthly_token_cap, monthly_cap_direct); END IF;
  END IF;
  cap_auto := NULL;
  IF p_policy ? 'auto_economy_after_prompts' AND jsonb_typeof(p_policy->'auto_economy_after_prompts') = 'number' THEN
    cap_auto := (p_policy->>'auto_economy_after_prompts')::integer;
    IF cap_auto IS NOT NULL AND cap_auto < 0 THEN cap_auto := NULL; END IF;
  END IF;
  econ_flag := lower(trim(both from COALESCE(p_policy->>'phil_model_route', 'standard'))) = 'economy';
  entitlement_cap_tier := cap_t;
  phil_daily_cap_override := cap_direct;
  phil_monthly_token_cap_override := monthly_cap_direct;
  economy_always := econ_flag;
  auto_economy_after := cap_auto;
  RETURN NEXT;
END;$$;
