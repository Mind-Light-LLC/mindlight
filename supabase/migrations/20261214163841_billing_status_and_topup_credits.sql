-- Migration: billing_status_and_topup_credits
-- Created:   2026-12-14T16:38:41.529Z
--
-- Additive schema and quota RPC support for:
--   1. Subscription lifecycle status enforcement: unpaid and canceled subscriptions
--      resolve effective Phil quota tier to Standard (free), while active, trialing,
--      and past_due preserve paid entitlements during Stripe smart-retry dunning.
--   2. Rollover organization Phil usage top-up packs ($20, $50, $100) backed by
--      public.nonprofit_ai_topup_purchases, drawn down FIFO only after monthly base
--      plan allowance is consumed so unused top-up balance rolls over across months.

-- 1. Rollover top-up purchases table (service_role managed, RLS enabled)
CREATE TABLE IF NOT EXISTS public.nonprofit_ai_topup_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  stripe_checkout_session_id text NOT NULL UNIQUE,
  pack_usd integer NOT NULL CHECK (pack_usd IN (20, 50, 100)),
  tokens_granted bigint NOT NULL CHECK (tokens_granted > 0),
  tokens_remaining bigint NOT NULL CHECK (tokens_remaining >= 0 AND tokens_remaining <= tokens_granted),
  cost_cap_usd_granted numeric(14, 6) NOT NULL CHECK (cost_cap_usd_granted > 0),
  cost_cap_usd_remaining numeric(14, 6) NOT NULL CHECK (cost_cap_usd_remaining >= 0 AND cost_cap_usd_remaining <= cost_cap_usd_granted),
  purchased_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  deleted_at timestamp with time zone
);

COMMENT ON TABLE public.nonprofit_ai_topup_purchases IS
  'Idempotent one-time organization Phil usage top-up packs ($20, $50, $100). Remaining balance rolls over across UTC month boundaries and draws down FIFO only after monthly base plan capacity is consumed.';

CREATE INDEX IF NOT EXISTS nonprofit_ai_topup_purchases_active_idx
  ON public.nonprofit_ai_topup_purchases (nonprofit_id, created_at, id)
  WHERE deleted_at IS NULL AND tokens_remaining > 0 AND cost_cap_usd_remaining > 0;

ALTER TABLE public.nonprofit_ai_topup_purchases ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.nonprofit_ai_topup_purchases FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.nonprofit_ai_topup_purchases TO service_role;

CREATE POLICY "Service role can manage nonprofit AI topup purchases"
  ON public.nonprofit_ai_topup_purchases
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 2. Idempotent top-up fulfillment RPC (service_role only)
CREATE OR REPLACE FUNCTION public.apply_nonprofit_ai_topup_pack(
  p_nonprofit_id text,
  p_checkout_session_id text,
  p_pack_usd integer,
  p_purchased_by uuid DEFAULT NULL::uuid
)
RETURNS public.nonprofit_ai_topup_purchases
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_np_id text := trim(both from COALESCE(p_nonprofit_id, ''));
  v_session_id text := trim(both from COALESCE(p_checkout_session_id, ''));
  v_tokens bigint;
  v_cost_usd numeric(14, 6);
  v_row public.nonprofit_ai_topup_purchases%ROWTYPE;
BEGIN
  IF v_np_id = '' THEN
    RAISE EXCEPTION 'nonprofit_id is required';
  END IF;
  IF v_session_id = '' THEN
    RAISE EXCEPTION 'checkout_session_id is required';
  END IF;

  IF p_pack_usd = 20 THEN
    v_tokens := 3000000;
    v_cost_usd := 9.00;
  ELSIF p_pack_usd = 50 THEN
    v_tokens := 7500000;
    v_cost_usd := 22.50;
  ELSIF p_pack_usd = 100 THEN
    v_tokens := 15000000;
    v_cost_usd := 45.00;
  ELSE
    RAISE EXCEPTION 'unsupported top-up pack amount: %', p_pack_usd;
  END IF;

  INSERT INTO public.nonprofit_ai_topup_purchases (
    nonprofit_id,
    stripe_checkout_session_id,
    pack_usd,
    tokens_granted,
    tokens_remaining,
    cost_cap_usd_granted,
    cost_cap_usd_remaining,
    purchased_by
  )
  VALUES (
    v_np_id,
    v_session_id,
    p_pack_usd,
    v_tokens,
    v_tokens,
    v_cost_usd,
    v_cost_usd,
    p_purchased_by
  )
  ON CONFLICT (stripe_checkout_session_id) DO NOTHING;

  SELECT * INTO v_row
  FROM public.nonprofit_ai_topup_purchases
  WHERE stripe_checkout_session_id = v_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'failed to record or read top-up purchase for session %', v_session_id;
  END IF;

  IF v_row.nonprofit_id <> v_np_id THEN
    RAISE EXCEPTION 'checkout session % belongs to another organization', v_session_id;
  END IF;

  RETURN v_row;
END;
$function$;

ALTER FUNCTION public.apply_nonprofit_ai_topup_pack(text, text, integer, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.apply_nonprofit_ai_topup_pack(text, text, integer, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_nonprofit_ai_topup_pack(text, text, integer, uuid)
  TO service_role;

-- 3. record_nonprofit_ai_token_usage: draws down rollover top-up packs FIFO on overflow
CREATE OR REPLACE FUNCTION public.record_nonprofit_ai_token_usage(
  np_id text,
  prompt_token_delta bigint DEFAULT 0,
  completion_token_delta bigint DEFAULT 0,
  total_token_delta bigint DEFAULT NULL::bigint,
  request_delta integer DEFAULT 1,
  happened_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
  cost_usd_delta numeric DEFAULT 0
)
RETURNS public.nonprofit_ai_monthly_usage
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_prompt bigint := GREATEST(COALESCE(prompt_token_delta, 0), 0);
  v_completion bigint := GREATEST(COALESCE(completion_token_delta, 0), 0);
  v_total bigint := GREATEST(COALESCE(total_token_delta, v_prompt + v_completion), 0);
  v_requests integer := GREATEST(COALESCE(request_delta, 0), 0);
  v_cost numeric := GREATEST(COALESCE(cost_usd_delta, 0), 0);
  v_month date := date_trunc('month', timezone('utc'::text, COALESCE(happened_at, now())))::date;
  v_prev_tokens bigint := 0;
  v_prev_cost numeric := 0;
  v_plan_type text;
  v_sub_status text;
  v_effective_plan text;
  v_trial_ends timestamp with time zone;
  v_policy jsonb;
  q record;
  v_token_overflow bigint := 0;
  v_cost_overflow numeric := 0;
  v_take_tokens bigint;
  v_take_cost numeric;
  v_pack record;
  v_row public.nonprofit_ai_monthly_usage%ROWTYPE;
BEGIN
  SELECT COALESCE(m.total_tokens, 0), COALESCE(m.cost_usd, 0)
  INTO v_prev_tokens, v_prev_cost
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id AND m.month_start = v_month
  FOR UPDATE;

  v_prev_tokens := COALESCE(v_prev_tokens, 0);
  v_prev_cost := COALESCE(v_prev_cost, 0);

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
    last_request_at = GREATEST(
      COALESCE(public.nonprofit_ai_monthly_usage.last_request_at, EXCLUDED.last_request_at),
      EXCLUDED.last_request_at
    ),
    updated_at = timezone('utc'::text, now())
  RETURNING * INTO v_row;

  SELECT n.plan_type, n.subscription_status, n.trial_ends_at, COALESCE(n.ai_policy, '{}'::jsonb)
  INTO v_plan_type, v_sub_status, v_trial_ends, v_policy
  FROM public.nonprofits n
  WHERE n.id = np_id;

  IF FOUND THEN
    v_effective_plan := CASE
      WHEN lower(trim(both from COALESCE(v_sub_status, ''))) IN ('unpaid', 'canceled') THEN 'free'
      ELSE v_plan_type
    END;
    SELECT * INTO q
    FROM public.resolve_nonprofit_phil_quota_params(v_effective_plan, v_trial_ends, v_policy);

    IF q.monthly_token_cap IS NOT NULL THEN
      v_token_overflow :=
        GREATEST(v_prev_tokens + v_total - q.monthly_token_cap, 0)
        - GREATEST(v_prev_tokens - q.monthly_token_cap, 0);
    END IF;

    IF q.monthly_cost_cap_usd IS NOT NULL THEN
      v_cost_overflow :=
        GREATEST(v_prev_cost + v_cost - q.monthly_cost_cap_usd, 0)
        - GREATEST(v_prev_cost - q.monthly_cost_cap_usd, 0);
    END IF;

    IF v_token_overflow > 0 OR v_cost_overflow > 0 THEN
      FOR v_pack IN
        SELECT id, tokens_remaining, cost_cap_usd_remaining
        FROM public.nonprofit_ai_topup_purchases
        WHERE nonprofit_id = np_id
          AND deleted_at IS NULL
          AND (tokens_remaining > 0 OR cost_cap_usd_remaining > 0)
        ORDER BY created_at ASC, id ASC
        FOR UPDATE
      LOOP
        EXIT WHEN v_token_overflow <= 0 AND v_cost_overflow <= 0;
        v_take_tokens := LEAST(v_pack.tokens_remaining, GREATEST(v_token_overflow, 0));
        v_take_cost := LEAST(v_pack.cost_cap_usd_remaining, GREATEST(v_cost_overflow, 0));
        IF v_take_tokens > 0 OR v_take_cost > 0 THEN
          UPDATE public.nonprofit_ai_topup_purchases
          SET tokens_remaining = tokens_remaining - v_take_tokens,
              cost_cap_usd_remaining = cost_cap_usd_remaining - v_take_cost,
              updated_at = timezone('utc'::text, now())
          WHERE id = v_pack.id;
          v_token_overflow := v_token_overflow - v_take_tokens;
          v_cost_overflow := v_cost_overflow - v_take_cost;
        END IF;
      END LOOP;
    END IF;
  END IF;

  RETURN v_row;
END;
$function$;

ALTER FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_nonprofit_ai_token_usage(
  text, bigint, bigint, bigint, integer, timestamp with time zone, numeric
) TO service_role;

-- 4. claim_agent_credit: honors unpaid/canceled downgrade and rollover top-up headroom
CREATE OR REPLACE FUNCTION public.claim_agent_credit(
  np_id text,
  actor_id uuid DEFAULT NULL::uuid,
  action_name text DEFAULT 'assist'::text,
  assistant_key text DEFAULT NULL::text
)
RETURNS TABLE(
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
  current_count integer;
  last_date date;
  max_daily integer;
  v_plan_type text;
  v_sub_status text;
  v_effective_plan text;
  v_trial_ends timestamp with time zone;
  v_policy jsonb;
  remaining_after integer;
  next_reset timestamp with time zone := date_trunc('day', timezone('utc'::text, now())) + interval '1 day';
  q record;
  econ_run boolean;
  month_used bigint := 0;
  month_remaining bigint := 0;
  month_cap bigint := NULL;
  cost_used numeric := 0;
  cost_remaining numeric := 0;
  cost_cap numeric := NULL;
  topup_tokens bigint := 0;
  topup_cost numeric := 0;
BEGIN
  SELECT n.plan_type, n.subscription_status, n.trial_ends_at, COALESCE(n.ai_policy, '{}'::jsonb)
  INTO v_plan_type, v_sub_status, v_trial_ends, v_policy
  FROM public.nonprofits n
  WHERE n.id = np_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'nonprofit not found';
  END IF;

  v_effective_plan := CASE
    WHEN lower(trim(both from COALESCE(v_sub_status, ''))) IN ('unpaid', 'canceled') THEN 'free'
    ELSE v_plan_type
  END;

  SELECT * INTO q
  FROM public.resolve_nonprofit_phil_quota_params(v_effective_plan, v_trial_ends, v_policy);

  max_daily := q.max_daily;

  SELECT COALESCE(m.total_tokens, 0), COALESCE(m.cost_usd, 0)
  INTO month_used, cost_used
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id
    AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;

  month_used := COALESCE(month_used, 0);
  cost_used := COALESCE(cost_used, 0);

  SELECT COALESCE(SUM(t.tokens_remaining), 0), COALESCE(SUM(t.cost_cap_usd_remaining), 0)
  INTO topup_tokens, topup_cost
  FROM public.nonprofit_ai_topup_purchases t
  WHERE t.nonprofit_id = np_id
    AND t.deleted_at IS NULL
    AND t.tokens_remaining > 0
    AND t.cost_cap_usd_remaining > 0;

  topup_tokens := COALESCE(topup_tokens, 0);
  topup_cost := COALESCE(topup_cost, 0);

  IF q.monthly_token_cap IS NOT NULL THEN
    month_remaining := GREATEST(q.monthly_token_cap - month_used, 0) + topup_tokens;
    month_cap := GREATEST(q.monthly_token_cap, month_used) + topup_tokens;
  END IF;

  IF q.monthly_cost_cap_usd IS NOT NULL THEN
    cost_remaining := GREATEST(q.monthly_cost_cap_usd - cost_used, 0) + topup_cost;
    cost_cap := GREATEST(q.monthly_cost_cap_usd, cost_used) + topup_cost;
  END IF;

  INSERT INTO public.nonprofit_agent_usage (nonprofit_id, daily_requests_count, last_request_date)
  VALUES (np_id, 0, CURRENT_DATE)
  ON CONFLICT (nonprofit_id) DO NOTHING;

  SELECT u.daily_requests_count, u.last_request_date
  INTO current_count, last_date
  FROM public.nonprofit_agent_usage u
  WHERE u.nonprofit_id = np_id
  FOR UPDATE;

  IF last_date IS NULL OR last_date < CURRENT_DATE THEN
    current_count := 0;
    UPDATE public.nonprofit_agent_usage
    SET daily_requests_count = 0, last_request_date = CURRENT_DATE
    WHERE nonprofit_id = np_id;
  END IF;

  econ_run := q.economy_always OR (q.auto_economy_after IS NOT NULL AND current_count >= q.auto_economy_after);

  IF (month_cap IS NOT NULL AND month_remaining <= 0)
     OR (cost_cap IS NOT NULL AND cost_remaining <= 0) THEN
    INSERT INTO public.nonprofit_agent_usage_events (
      nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type
    )
    VALUES (
      np_id, actor_id, assistant_key, action_name, FALSE,
      GREATEST(max_daily - current_count, 0), COALESCE(v_effective_plan, 'free')
    );
    RETURN QUERY SELECT
      FALSE, GREATEST(max_daily - current_count, 0), next_reset,
      COALESCE(v_effective_plan, 'free'), econ_run, q.effective_tier,
      month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
    RETURN;
  END IF;

  IF current_count >= max_daily THEN
    INSERT INTO public.nonprofit_agent_usage_events (
      nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type
    )
    VALUES (
      np_id, actor_id, assistant_key, action_name, FALSE,
      GREATEST(max_daily - current_count, 0), COALESCE(v_effective_plan, 'free')
    );
    RETURN QUERY SELECT
      FALSE, GREATEST(max_daily - current_count, 0), next_reset,
      COALESCE(v_effective_plan, 'free'), econ_run, q.effective_tier,
      month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
    RETURN;
  END IF;

  UPDATE public.nonprofit_agent_usage
  SET daily_requests_count = current_count + 1,
      last_request_date = CURRENT_DATE,
      total_requests_all_time = COALESCE(total_requests_all_time, 0) + 1
  WHERE nonprofit_id = np_id;

  remaining_after := GREATEST(max_daily - (current_count + 1), 0);

  INSERT INTO public.nonprofit_agent_usage_events (
    nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type
  )
  VALUES (
    np_id, actor_id, assistant_key, action_name, TRUE,
    remaining_after, COALESCE(v_effective_plan, 'free')
  );

  RETURN QUERY SELECT
    TRUE, remaining_after, next_reset,
    COALESCE(v_effective_plan, 'free'), econ_run, q.effective_tier,
    month_cap, month_used, month_remaining, cost_cap, cost_used, cost_remaining;
END;
$function$;

ALTER FUNCTION public.claim_agent_credit(text, uuid, text, text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.claim_agent_credit(text, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_agent_credit(text, uuid, text, text)
  TO service_role;

-- 5. get_nonprofit_ai_limit_context: surfaces subscription_status and top-up balance
CREATE OR REPLACE FUNCTION public.get_nonprofit_ai_limit_context(np_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  r record;
  q record;
  u record;
  today_count integer;
  v_effective_plan text;
  trial_active boolean;
  econ_active boolean;
  adjusted boolean;
  month_usage record;
  month_cap bigint;
  month_used bigint;
  month_remaining bigint;
  month_pct numeric;
  cost_cap numeric;
  cost_used numeric;
  cost_remaining numeric;
  cost_pct numeric;
  topup_tokens bigint := 0;
  topup_cost numeric := 0;
  topup_packs integer := 0;
BEGIN
  SELECT id, plan_type, subscription_status, trial_ends_at, COALESCE(ai_policy, '{}'::jsonb) AS ai_policy
  INTO r
  FROM public.nonprofits
  WHERE id = np_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_effective_plan := CASE
    WHEN lower(trim(both from COALESCE(r.subscription_status, ''))) IN ('unpaid', 'canceled') THEN 'free'
    ELSE r.plan_type
  END;

  SELECT * INTO q
  FROM public.resolve_nonprofit_phil_quota_params(v_effective_plan, r.trial_ends_at, r.ai_policy);

  trial_active := COALESCE(v_effective_plan, 'free') = 'free'
    AND r.trial_ends_at IS NOT NULL
    AND r.trial_ends_at > timezone('utc'::text, now());

  SELECT u0.daily_requests_count, u0.last_request_date
  INTO u
  FROM public.nonprofit_agent_usage u0
  WHERE u0.nonprofit_id = np_id;

  IF u.last_request_date IS NULL OR u.last_request_date < CURRENT_DATE THEN
    today_count := 0;
  ELSE
    today_count := COALESCE(u.daily_requests_count, 0);
  END IF;

  econ_active := q.economy_always OR (q.auto_economy_after IS NOT NULL AND today_count >= q.auto_economy_after);
  adjusted := q.entitlement_cap_tier IS NOT NULL
    OR q.phil_daily_cap_override IS NOT NULL
    OR q.phil_monthly_token_cap_override IS NOT NULL
    OR q.phil_monthly_cost_cap_usd_override IS NOT NULL
    OR q.economy_always
    OR q.auto_economy_after IS NOT NULL;

  SELECT m.prompt_tokens, m.completion_tokens, m.total_tokens, m.request_count, m.last_request_at, m.cost_usd
  INTO month_usage
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id
    AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;

  SELECT
    COALESCE(SUM(t.tokens_remaining), 0),
    COALESCE(SUM(t.cost_cap_usd_remaining), 0),
    COUNT(*)::integer
  INTO topup_tokens, topup_cost, topup_packs
  FROM public.nonprofit_ai_topup_purchases t
  WHERE t.nonprofit_id = np_id
    AND t.deleted_at IS NULL
    AND t.tokens_remaining > 0
    AND t.cost_cap_usd_remaining > 0;

  topup_tokens := COALESCE(topup_tokens, 0);
  topup_cost := COALESCE(topup_cost, 0);
  topup_packs := COALESCE(topup_packs, 0);

  month_used := COALESCE(month_usage.total_tokens, 0);
  IF q.monthly_token_cap IS NOT NULL THEN
    month_remaining := GREATEST(q.monthly_token_cap - month_used, 0) + topup_tokens;
    month_cap := GREATEST(q.monthly_token_cap, month_used) + topup_tokens;
  ELSE
    month_remaining := 0;
    month_cap := NULL;
  END IF;
  month_pct := CASE
    WHEN month_cap IS NULL OR month_cap <= 0 THEN NULL
    ELSE ROUND((month_remaining::numeric / month_cap::numeric) * 100, 2)
  END;

  cost_used := COALESCE(month_usage.cost_usd, 0);
  IF q.monthly_cost_cap_usd IS NOT NULL THEN
    cost_remaining := GREATEST(q.monthly_cost_cap_usd - cost_used, 0) + topup_cost;
    cost_cap := GREATEST(q.monthly_cost_cap_usd, cost_used) + topup_cost;
  ELSE
    cost_remaining := 0;
    cost_cap := NULL;
  END IF;
  cost_pct := CASE
    WHEN cost_cap IS NULL OR cost_cap <= 0 THEN NULL
    ELSE ROUND((cost_remaining / cost_cap) * 100, 2)
  END;

  RETURN jsonb_build_object(
    'raw_plan_type', r.plan_type,
    'subscription_status', r.subscription_status,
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
    'phil_monthly_base_token_cap', q.monthly_token_cap,
    'phil_monthly_token_cap_override', q.phil_monthly_token_cap_override,
    'phil_monthly_tokens_used', month_used,
    'phil_monthly_tokens_remaining', month_remaining,
    'phil_topup_tokens_remaining', topup_tokens,
    'phil_topup_packs_active', topup_packs,
    'phil_monthly_tokens_prompt', COALESCE(month_usage.prompt_tokens, 0),
    'phil_monthly_tokens_completion', COALESCE(month_usage.completion_tokens, 0),
    'phil_monthly_request_count', COALESCE(month_usage.request_count, 0),
    'phil_monthly_last_request_at', month_usage.last_request_at,
    'phil_monthly_percent_remaining', month_pct,
    'phil_monthly_cost_cap_usd', cost_cap,
    'phil_monthly_cost_base_cap_usd', q.monthly_cost_cap_usd,
    'phil_monthly_cost_topup_remaining_usd', topup_cost,
    'phil_monthly_cost_cap_usd_override', q.phil_monthly_cost_cap_usd_override,
    'phil_monthly_cost_used_usd', cost_used,
    'phil_monthly_cost_remaining_usd', cost_remaining,
    'phil_monthly_cost_percent_remaining', cost_pct
  );
END;
$function$;

ALTER FUNCTION public.get_nonprofit_ai_limit_context(text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.get_nonprofit_ai_limit_context(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_nonprofit_ai_limit_context(text)
  TO service_role;
