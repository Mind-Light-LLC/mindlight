/**
 * Workspace AI quota claim, shared by Phil entry points that spend LLM tokens.
 *
 * The Phil Edge engine gates every assistant turn with the claim_agent_credit RPC (daily +
 * monthly token quota). phil-v2 — the PRIMARY chat path — did not, so free-tier
 * members got unlimited Phil and Pro's rate limit meant nothing. This helper
 * centralizes the claim so every spending entry point enforces the same quota.
 *
 * The RPC returns allowed=false (and records a usage event) when the workspace is
 * over its daily or monthly cap. Callers should stop before any LLM call.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export type AgentCreditQuota = {
  allowed: boolean;
  remaining: number;
  resetAt: string | null;
  planType: string;
  /**
   * The month's DOLLAR ceiling and month-to-date spend for the workspace, from
   * the same RPC. Surfaced so an operator can see which of the two ceilings
   * refused a turn; a refusal reads identically to the caller either way, and
   * these numbers never reach customer-facing copy (PRICING_MODEL.md's hard
   * line: capability language on the outside, meters on the inside).
   *
   * Null on a pre-migration database, which is why every consumer must treat
   * these as optional rather than assuming the columns are there.
   */
  monthlyCostCapUsd: number | null;
  monthlyCostUsedUsd: number | null;
  monthlyCostRemainingUsd: number | null;
  /**
   * The monthly cache-weighted TOKEN ceiling and where the workspace stands against it.
   *
   * The RPC has always returned these three and this helper always dropped them, so no
   * caller could tell a daily refusal from a monthly one, or warn anyone before either.
   * `reset_at` cannot close that gap: it is tomorrow's UTC midnight in BOTH cases (see
   * `philQuotaCopy.deriveLimitKind`), so which ceiling bound has to be derived from these
   * numbers. Null on a pre-migration database.
   */
  monthlyTokenCap: number | null;
  monthlyTokensUsed: number | null;
  monthlyTokensRemaining: number | null;
};

/** Numeric columns arrive from PostgREST as number or numeric-string. */
function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export async function claimAgentCredit(
  supabase: SupabaseClient,
  input: {
    nonprofitId: string;
    actorId?: string | null;
    actionName?: string;
    assistantKey?: string | null;
  },
): Promise<AgentCreditQuota> {
  const { data, error } = await supabase.rpc('claim_agent_credit', {
    np_id: input.nonprofitId,
    actor_id: input.actorId ?? null,
    action_name: input.actionName ?? 'assist',
    assistant_key: input.assistantKey ?? null,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Unable to evaluate workspace AI quota.');
  return {
    allowed: Boolean((row as Record<string, unknown>).allowed),
    remaining:
      typeof (row as Record<string, unknown>).remaining === 'number'
        ? ((row as Record<string, unknown>).remaining as number)
        : 0,
    resetAt: ((row as Record<string, unknown>).reset_at as string | null) ?? null,
    planType: ((row as Record<string, unknown>).plan_type as string) ?? 'free',
    monthlyCostCapUsd: numberOrNull((row as Record<string, unknown>).monthly_cost_cap_usd),
    monthlyCostUsedUsd: numberOrNull((row as Record<string, unknown>).monthly_cost_used_usd),
    monthlyCostRemainingUsd: numberOrNull(
      (row as Record<string, unknown>).monthly_cost_remaining_usd,
    ),
    monthlyTokenCap: numberOrNull((row as Record<string, unknown>).monthly_token_cap),
    monthlyTokensUsed: numberOrNull((row as Record<string, unknown>).monthly_tokens_used),
    monthlyTokensRemaining: numberOrNull((row as Record<string, unknown>).monthly_tokens_remaining),
  };
}
