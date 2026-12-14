import type { PendingAiLimitContext } from './types';

export function coerceAiLimits(
  raw: PendingAiLimitContext | Record<string, unknown> | null | undefined,
): PendingAiLimitContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const philCap = (raw as PendingAiLimitContext).phil_daily_cap;
  const monthlyCap = (raw as PendingAiLimitContext).phil_monthly_token_cap;
  return {
    raw_plan_type: (raw as PendingAiLimitContext).raw_plan_type ?? null,
    trial_active: Boolean((raw as PendingAiLimitContext).trial_active),
    effective_tier:
      typeof (raw as PendingAiLimitContext).effective_tier === 'string'
        ? (raw as PendingAiLimitContext).effective_tier
        : undefined,
    phil_daily_cap: typeof philCap === 'number' && Number.isFinite(philCap) ? philCap : undefined,
    phil_monthly_token_cap:
      typeof monthlyCap === 'number' && Number.isFinite(monthlyCap) ? monthlyCap : null,
    phil_monthly_token_cap_override:
      (raw as PendingAiLimitContext).phil_monthly_token_cap_override ?? null,
    phil_monthly_tokens_used:
      typeof (raw as PendingAiLimitContext).phil_monthly_tokens_used === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_tokens_used
        : undefined,
    phil_monthly_tokens_remaining:
      typeof (raw as PendingAiLimitContext).phil_monthly_tokens_remaining === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_tokens_remaining
        : undefined,
    phil_monthly_tokens_prompt:
      typeof (raw as PendingAiLimitContext).phil_monthly_tokens_prompt === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_tokens_prompt
        : undefined,
    phil_monthly_tokens_completion:
      typeof (raw as PendingAiLimitContext).phil_monthly_tokens_completion === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_tokens_completion
        : undefined,
    phil_monthly_request_count:
      typeof (raw as PendingAiLimitContext).phil_monthly_request_count === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_request_count
        : undefined,
    phil_monthly_last_request_at:
      (raw as PendingAiLimitContext).phil_monthly_last_request_at ?? null,
    phil_monthly_percent_remaining:
      typeof (raw as PendingAiLimitContext).phil_monthly_percent_remaining === 'number'
        ? (raw as PendingAiLimitContext).phil_monthly_percent_remaining
        : null,
    month_start: (raw as PendingAiLimitContext).month_start ?? null,
    phil_model_route:
      typeof (raw as PendingAiLimitContext).phil_model_route === 'string'
        ? (raw as PendingAiLimitContext).phil_model_route
        : undefined,
    phil_prompts_today:
      typeof (raw as PendingAiLimitContext).phil_prompts_today === 'number'
        ? (raw as PendingAiLimitContext).phil_prompts_today
        : undefined,
    limits_adjusted: Boolean((raw as PendingAiLimitContext).limits_adjusted),
    entitlement_cap_tier: (raw as PendingAiLimitContext).entitlement_cap_tier ?? null,
    phil_daily_cap_override: (raw as PendingAiLimitContext).phil_daily_cap_override ?? null,
  };
}
