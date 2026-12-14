-- Phil dollar cost meter.
--
-- WHY: the monthly cap is denominated in cache-weighted tokens
-- (`computeBillablePhilTokenUsage`), which is cost-aware about CACHING and blind
-- to MODEL PRICE. A Haiku turn and a Sonnet turn spend the same cap for 3x
-- different money, so every cost saving we land (cache posture, economy routing,
-- a cheaper specialist vendor) is invisible to the customer: their allowance is
-- unchanged and someone has to hand-edit four token numbers to pass the saving
-- on. Metering in DOLLARS makes the saving flow to the customer as more turns,
-- automatically, and makes the tier ceiling mean the thing the margin is
-- actually made of.
--
-- Measured 2026-09-01 from prod `phil_llm_calls` (the reason this exists):
--   real-user calls Aug: median prompt 24,860 tok, ONE call at 360,491 ($1.16)
--   34 calls priced at $0 because `model` came through as 'unknown'
--   billed multiplier 0.647 at the live 1h TTL against a 0.540 5m counterfactual
--
-- POSTURE: the dollar caps seeded here are PARITY with the existing token caps
-- at Sonnet's input rate (1M billable tokens ~ $3), NOT the margin numbers. This
-- migration ships the instrument and changes no customer's allowance. Lowering
-- the ceilings to the margin targets is a separate, human pricing decision.
--
-- Both caps are enforced; whichever binds first wins. Retiring the token cap in
-- favour of this one is the follow-up that turns cost work into turns.

-- 1. The rollup carries dollars alongside tokens. -----------------------------

ALTER TABLE public.nonprofit_ai_monthly_usage
  ADD COLUMN IF NOT EXISTS cost_usd numeric(14, 6) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.nonprofit_ai_monthly_usage.cost_usd IS
  'Month-to-date estimated provider spend in USD, summed from the same per-call estimate stored on phil_llm_calls.cost_usd_estimate. An ESTIMATE: it prices from MODEL_PRICING and the resolved cache TTL, not from an invoice.';

-- 2. record_nonprofit_ai_token_usage accepts a cost delta. --------------------
-- Signature change, so DROP + CREATE rather than CREATE OR REPLACE. The new
-- argument carries a default, so an in-flight caller that omits it still works.

DROP FUNCTION IF EXISTS public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone
);

CREATE FUNCTION public.record_nonprofit_ai_token_usage(
  np_id text,
  prompt_token_delta bigint DEFAULT 0,
  completion_token_delta bigint DEFAULT 0,
  total_token_delta bigint DEFAULT NULL::bigint,
  request_delta integer DEFAULT 1,
  happened_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
  cost_usd_delta numeric DEFAULT 0
) RETURNS public.nonprofit_ai_monthly_usage
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
AS $function$
DECLARE
  v_prompt BIGINT := GREATEST(COALESCE(prompt_token_delta, 0), 0);
  v_completion BIGINT := GREATEST(COALESCE(completion_token_delta, 0), 0);
  v_total BIGINT := GREATEST(COALESCE(total_token_delta, v_prompt + v_completion), 0);
  v_requests INTEGER := GREATEST(COALESCE(request_delta, 0), 0);
  v_cost NUMERIC := GREATEST(COALESCE(cost_usd_delta, 0), 0);
  v_month DATE := date_trunc('month', timezone('utc'::text, COALESCE(happened_at, now())))::date;
  v_row public.nonprofit_ai_monthly_usage%ROWTYPE;
BEGIN
  INSERT INTO public.nonprofit_ai_monthly_usage (
    nonprofit_id, month_start, prompt_tokens, completion_tokens, total_tokens,
    request_count, last_request_at, cost_usd
  )
  VALUES (np_id, v_month, v_prompt, v_completion, v_total, v_requests, happened_at, v_cost)
  ON CONFLICT (nonprofit_id, month_start) DO UPDATE SET
    prompt_tokens = public.nonprofit_ai_monthly_usage.prompt_tokens + EXCLUDED.prompt_tokens,
    completion_tokens = public.nonprofit_ai_monthly_usage.completion_tokens + EXCLUDED.completion_tokens,
    total_tokens = public.nonprofit_ai_monthly_usage.total_tokens + EXCLUDED.total_tokens,
    request_count = public.nonprofit_ai_monthly_usage.request_count + EXCLUDED.request_count,
    cost_usd = public.nonprofit_ai_monthly_usage.cost_usd + EXCLUDED.cost_usd,
    last_request_at = GREATEST(COALESCE(public.nonprofit_ai_monthly_usage.last_request_at, EXCLUDED.last_request_at), EXCLUDED.last_request_at),
    updated_at = timezone('utc'::text, now())
  RETURNING * INTO v_row;
  RETURN v_row;
END;$function$;

ALTER FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) OWNER TO postgres;

-- A new function is born EXECUTE-granted to PUBLIC. This one is SECURITY
-- DEFINER and writes the billing ledger, so the recreated grants must match the
-- pre-migration ACL exactly: postgres + service_role, nobody else.
REVOKE ALL ON FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) TO service_role;

-- 3. The resolver carries a dollar ceiling per tier. --------------------------
-- Not SECURITY DEFINER and reads no table: it is a pure function of its three
-- arguments, which is why anon/authenticated may execute it. That posture is
-- preserved deliberately, not inherited by accident.

DROP FUNCTION IF EXISTS public.resolve_nonprofit_phil_quota_params(
  text, timestamp with time zone, jsonb
);

CREATE FUNCTION public.resolve_nonprofit_phil_quota_params(
  p_plan text,
  p_trial_ends timestamp with time zone,
  p_policy jsonb
) RETURNS TABLE(
  max_daily integer,
  effective_tier text,
  economy_always boolean,
  auto_economy_after integer,
  entitlement_cap_tier text,
  phil_daily_cap_override integer,
  monthly_token_cap bigint,
  phil_monthly_token_cap_override bigint,
  monthly_cost_cap_usd numeric,
  phil_monthly_cost_cap_usd_override numeric
)
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
AS $function$
DECLARE
  trial_active boolean; base_tier text; cap_t text;
  cap_rank integer; base_rank integer; final_rank integer;
  cap_direct integer; cap_auto integer; econ_flag boolean; monthly_cap_direct bigint;
  cost_cap_direct numeric;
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
  -- PARITY with monthly_token_cap at Sonnet's input rate ($3 per 1M billable
  -- tokens). Deliberately not the margin ceiling: this ships the meter without
  -- moving anyone's allowance. See the header.
  monthly_cost_cap_usd := CASE final_rank WHEN 0 THEN 4.50 WHEN 1 THEN 18.00 WHEN 2 THEN 36.00 ELSE 180.00 END;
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
  cost_cap_direct := NULL;
  IF p_policy ? 'phil_monthly_cost_cap_usd' AND jsonb_typeof(p_policy->'phil_monthly_cost_cap_usd') = 'number' THEN
    cost_cap_direct := (p_policy->>'phil_monthly_cost_cap_usd')::numeric;
    IF cost_cap_direct IS NOT NULL AND cost_cap_direct >= 0 THEN monthly_cost_cap_usd := LEAST(monthly_cost_cap_usd, cost_cap_direct); END IF;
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
  phil_monthly_cost_cap_usd_override := cost_cap_direct;
  economy_always := econ_flag;
  auto_economy_after := cap_auto;
  RETURN NEXT;
END;$function$;

ALTER FUNCTION public.resolve_nonprofit_phil_quota_params(
  text, timestamp with time zone, jsonb
) OWNER TO postgres;

-- 4. claim_agent_credit enforces the dollar ceiling too. ----------------------
-- Order matters: the dollar check sits with the token check, BEFORE the daily
-- check, so an org over its money ceiling is refused for the same reason it
-- would be refused over its token ceiling rather than burning a daily credit.

DROP FUNCTION IF EXISTS public.claim_agent_credit(text, uuid, text, text);

CREATE FUNCTION public.claim_agent_credit(
  np_id text,
  actor_id uuid DEFAULT NULL::uuid,
  action_name text DEFAULT 'assist'::text,
  assistant_key text DEFAULT NULL::text
) RETURNS TABLE(
  allowed boolean,
  remaining integer,
  reset_at timestamp with time zone,
  plan_type text,
  economy_mode boolean,
  effective_tier text,
  monthly_token_cap bigint,
  monthly_tokens_used bigint,
  monthly_tokens_remaining bigint,
  monthly_cost_cap_usd numeric,
  monthly_cost_used_usd numeric,
  monthly_cost_remaining_usd numeric
)
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
AS $function$
DECLARE
  current_count INTEGER; last_date DATE; max_daily INTEGER;
  v_plan_type TEXT; v_trial_ends TIMESTAMPTZ; v_policy JSONB;
  remaining_after INTEGER; next_reset TIMESTAMPTZ := date_trunc('day', timezone('utc'::text, now())) + interval '1 day';
  q RECORD; econ_run BOOLEAN;
  month_used BIGINT := 0; month_remaining BIGINT := 0; month_cap BIGINT := NULL;
  cost_used NUMERIC := 0; cost_remaining NUMERIC := 0; cost_cap NUMERIC := NULL;
BEGIN
  SELECT n.plan_type, n.trial_ends_at, COALESCE(n.ai_policy, '{}'::jsonb) INTO v_plan_type, v_trial_ends, v_policy
  FROM public.nonprofits n WHERE n.id = np_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'nonprofit not found'; END IF;
  SELECT * INTO q FROM public.resolve_nonprofit_phil_quota_params(v_plan_type, v_trial_ends, v_policy);
  max_daily := q.max_daily;
  month_cap := q.monthly_token_cap;
  cost_cap := q.monthly_cost_cap_usd;
  SELECT COALESCE(m.total_tokens, 0), COALESCE(m.cost_usd, 0) INTO month_used, cost_used
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id
    AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;
  month_used := COALESCE(month_used, 0);
  cost_used := COALESCE(cost_used, 0);
  month_remaining := GREATEST(COALESCE(month_cap, 0) - month_used, 0);
  cost_remaining := GREATEST(COALESCE(cost_cap, 0) - cost_used, 0);
  INSERT INTO public.nonprofit_agent_usage (nonprofit_id, daily_requests_count, last_request_date)
  VALUES (np_id, 0, CURRENT_DATE) ON CONFLICT (nonprofit_id) DO NOTHING;
  SELECT u.daily_requests_count, u.last_request_date INTO current_count, last_date
  FROM public.nonprofit_agent_usage u WHERE u.nonprofit_id = np_id FOR UPDATE;
  IF last_date IS NULL OR last_date < CURRENT_DATE THEN
    current_count := 0;
    UPDATE public.nonprofit_agent_usage SET daily_requests_count = 0, last_request_date = CURRENT_DATE WHERE nonprofit_id = np_id;
  END IF;
  econ_run := q.economy_always OR (q.auto_economy_after IS NOT NULL AND current_count >= q.auto_economy_after);
  IF (month_cap IS NOT NULL AND month_used >= month_cap)
     OR (cost_cap IS NOT NULL AND cost_used >= cost_cap) THEN
    INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
    VALUES (np_id, actor_id, assistant_key, action_name, FALSE, GREATEST(max_daily - current_count, 0), COALESCE(v_plan_type, 'free'));
    RETURN QUERY SELECT FALSE, GREATEST(max_daily - current_count, 0), next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
    RETURN;
  END IF;
  IF current_count >= max_daily THEN
    INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
    VALUES (np_id, actor_id, assistant_key, action_name, FALSE, GREATEST(max_daily - current_count, 0), COALESCE(v_plan_type, 'free'));
    RETURN QUERY SELECT FALSE, GREATEST(max_daily - current_count, 0), next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
    RETURN;
  END IF;
  UPDATE public.nonprofit_agent_usage
  SET daily_requests_count = current_count + 1, last_request_date = CURRENT_DATE,
      total_requests_all_time = COALESCE(total_requests_all_time, 0) + 1
  WHERE nonprofit_id = np_id;
  remaining_after := GREATEST(max_daily - (current_count + 1), 0);
  INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
  VALUES (np_id, actor_id, assistant_key, action_name, TRUE, remaining_after, COALESCE(v_plan_type, 'free'));
  RETURN QUERY SELECT TRUE, remaining_after, next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
END;$function$;

ALTER FUNCTION public.claim_agent_credit(text, uuid, text, text) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.claim_agent_credit(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_agent_credit(text, uuid, text, text) TO service_role;

-- 5. The read-side context exposes the dollar meter. --------------------------
-- Staff and admin surfaces read this. The customer-facing copy stays in
-- capability language; PRICING_MODEL.md's hard line is that a customer never
-- sees COGS, so these fields are for Settings > Billing's admin transparency and
-- for staff ops, not for /pricing.

CREATE OR REPLACE FUNCTION public.get_nonprofit_ai_limit_context(np_id text)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
AS $function$
DECLARE
  r RECORD; q RECORD; u RECORD; today_count INTEGER;
  trial_active BOOLEAN; econ_active BOOLEAN; adjusted BOOLEAN;
  month_usage RECORD; month_cap BIGINT; month_used BIGINT; month_remaining BIGINT; month_pct NUMERIC;
  cost_cap NUMERIC; cost_used NUMERIC; cost_remaining NUMERIC; cost_pct NUMERIC;
BEGIN
  SELECT id, plan_type, trial_ends_at, COALESCE(ai_policy, '{}'::jsonb) AS ai_policy INTO r
  FROM public.nonprofits WHERE id = np_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO q FROM public.resolve_nonprofit_phil_quota_params(r.plan_type, r.trial_ends_at, r.ai_policy);
  trial_active := COALESCE(r.plan_type, 'free') = 'free' AND r.trial_ends_at IS NOT NULL AND r.trial_ends_at > timezone('utc'::text, now());
  SELECT u0.daily_requests_count, u0.last_request_date INTO u FROM public.nonprofit_agent_usage u0 WHERE u0.nonprofit_id = np_id;
  IF u.last_request_date IS NULL OR u.last_request_date < CURRENT_DATE THEN today_count := 0;
  ELSE today_count := COALESCE(u.daily_requests_count, 0); END IF;
  econ_active := q.economy_always OR (q.auto_economy_after IS NOT NULL AND today_count >= q.auto_economy_after);
  adjusted := q.entitlement_cap_tier IS NOT NULL OR q.phil_daily_cap_override IS NOT NULL OR q.phil_monthly_token_cap_override IS NOT NULL OR q.phil_monthly_cost_cap_usd_override IS NOT NULL OR q.economy_always OR q.auto_economy_after IS NOT NULL;
  SELECT m.prompt_tokens, m.completion_tokens, m.total_tokens, m.request_count, m.last_request_at, m.cost_usd INTO month_usage
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;
  month_cap := q.monthly_token_cap;
  month_used := COALESCE(month_usage.total_tokens, 0);
  month_remaining := GREATEST(COALESCE(month_cap, 0) - month_used, 0);
  month_pct := CASE WHEN month_cap IS NULL OR month_cap <= 0 THEN NULL ELSE ROUND((month_remaining::numeric / month_cap::numeric) * 100, 2) END;
  cost_cap := q.monthly_cost_cap_usd;
  cost_used := COALESCE(month_usage.cost_usd, 0);
  cost_remaining := GREATEST(COALESCE(cost_cap, 0) - cost_used, 0);
  cost_pct := CASE WHEN cost_cap IS NULL OR cost_cap <= 0 THEN NULL ELSE ROUND((cost_remaining / cost_cap) * 100, 2) END;
  RETURN jsonb_build_object(
    'raw_plan_type', r.plan_type,
    'trial_active', trial_active,
    'effective_tier', q.effective_tier,
    'phil_daily_cap', q.max_daily,
    'phil_model_route', CASE WHEN econ_active THEN 'economy' ELSE 'standard' END,
    'phil_prompts_today', today_count,
    'economy_always', q.economy_always,
    'economy_after_volume', q.auto_economy_after IS NOT NULL AND today_count >= q.auto_economy_after,
    'limits_adjusted', adjusted,
    'entitlement_cap_tier', q.entitlement_cap_tier,
    'phil_daily_cap_override', q.phil_daily_cap_override,
    'phil_monthly_token_cap', month_cap,
    'phil_monthly_token_cap_override', q.phil_monthly_token_cap_override,
    'phil_monthly_tokens_used', month_used,
    'phil_monthly_tokens_remaining', month_remaining,
    'phil_monthly_tokens_prompt', COALESCE(month_usage.prompt_tokens, 0),
    'phil_monthly_tokens_completion', COALESCE(month_usage.completion_tokens, 0),
    'phil_monthly_request_count', COALESCE(month_usage.request_count, 0),
    'phil_monthly_last_request_at', month_usage.last_request_at,
    'phil_monthly_percent_remaining', month_pct,
    'phil_monthly_cost_cap_usd', cost_cap,
    'phil_monthly_cost_cap_usd_override', q.phil_monthly_cost_cap_usd_override,
    'phil_monthly_cost_used_usd', cost_used,
    'phil_monthly_cost_remaining_usd', cost_remaining,
    'phil_monthly_cost_percent_remaining', cost_pct
  );
END;$function$;

COMMENT ON COLUMN public.nonprofits.ai_policy IS 'Optional overrides: entitlement_cap_tier (free|plus|pro|verified|…), phil_daily_prompt_cap (int), phil_monthly_token_cap (bigint), phil_monthly_cost_cap_usd (numeric), phil_model_route (standard|economy), auto_economy_after_prompts (int, uses today''s count before increment).';
