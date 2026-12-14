import { billedPromptEquivalent } from './philCachePricing.ts';

export type PhilTokenUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

type RawUsage = {
  promptTokens?: unknown;
  completionTokens?: unknown;
  totalTokens?: unknown;
};

const safeInt = (value: unknown) => {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
};

export const normalizePhilTokenUsage = (usage?: RawUsage | null): PhilTokenUsage | null => {
  if (!usage) return null;
  const promptTokens = safeInt(usage.promptTokens);
  const completionTokens = safeInt(usage.completionTokens);
  const totalTokens = safeInt(usage.totalTokens) || promptTokens + completionTokens;
  if (promptTokens === 0 && completionTokens === 0 && totalTokens === 0) return null;
  return {
    promptTokens,
    completionTokens,
    totalTokens,
  };
};

export const sumPhilTokenUsage = (
  ...parts: Array<PhilTokenUsage | RawUsage | null | undefined>
): PhilTokenUsage | null => {
  const total = parts.reduce<PhilTokenUsage>(
    (acc, part) => {
      const normalized = normalizePhilTokenUsage(part);
      if (!normalized) return acc;
      return {
        promptTokens: acc.promptTokens + normalized.promptTokens,
        completionTokens: acc.completionTokens + normalized.completionTokens,
        totalTokens: acc.totalTokens + normalized.totalTokens,
      };
    },
    { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  );

  return total.totalTokens > 0 ? total : null;
};

export const extractGeminiUsage = (payload: Record<string, unknown> | null | undefined) =>
  normalizePhilTokenUsage(
    payload?.usageMetadata && typeof payload.usageMetadata === 'object'
      ? {
          promptTokens: (payload.usageMetadata as Record<string, unknown>).promptTokenCount,
          completionTokens: (payload.usageMetadata as Record<string, unknown>).candidatesTokenCount,
          totalTokens: (payload.usageMetadata as Record<string, unknown>).totalTokenCount,
        }
      : null,
  );

/**
 * Cache-weighted "billable" usage mirroring Anthropic's real pricing, so the
 * monthly workspace quota meters true cost rather than raw volume. `promptTokens`
 * as reported already includes cache reads + writes at FULL volume — the source
 * of the ~10x over-meter on cache-heavy turns. Re-weight to Anthropic's rates:
 * fresh input 1x, cache read 0.1x, cache write 1.25x at the 5m TTL and 2x at 1h;
 * output stays 1x. A turn whose prompt is mostly cache reads now costs a
 * fraction of its raw token count against the cap, matching what it costs.
 *
 * The write multiplier comes from `philCachePricing` rather than a literal here,
 * because this meter and `estimateCostUsdCached` disagreeing about the price of
 * a write is how the token cap and the dollar cap drift apart.
 *
 * Cache-weighting is model-BLIND: a Haiku billable token and a Sonnet billable
 * token cost 3x different money. That is exactly the gap `cost_usd` closes, and
 * the reason the dollar ceiling, not this one, is the cap to trust.
 */
export const computeBillablePhilTokenUsage = (usage: {
  promptTokens?: unknown;
  completionTokens?: unknown;
  cacheReadTokens?: unknown;
  cacheWriteTokens?: unknown;
}): PhilTokenUsage | null => {
  const prompt = safeInt(usage.promptTokens);
  const completion = safeInt(usage.completionTokens);
  const cacheRead = safeInt(usage.cacheReadTokens);
  const cacheWrite = safeInt(usage.cacheWriteTokens);
  const billablePrompt = Math.round(
    billedPromptEquivalent({
      promptTokens: prompt,
      cacheReadTokens: cacheRead,
      cacheWriteTokens: cacheWrite,
    }),
  );
  const totalTokens = billablePrompt + completion;
  if (totalTokens <= 0) return null;
  return { promptTokens: billablePrompt, completionTokens: completion, totalTokens };
};

export const persistPhilTokenUsage = async ({
  supabase,
  nonprofitId,
  usage,
  happenedAt,
  costUsd,
}: {
  supabase: {
    rpc: (
      fn: string,
      params: Record<string, unknown>,
    ) => Promise<{ error?: { message?: string } | null }>;
  };
  nonprofitId: string;
  usage?: PhilTokenUsage | null;
  happenedAt?: string | null;
  /**
   * Estimated USD for the same turn, from `estimateCostUsdCached`. Omitted or
   * non-finite records 0 rather than failing the write: a turn that meters its
   * tokens and not its dollars is still worth recording, and the caller logs
   * the gap. Model-aware, which the token total above is not.
   */
  costUsd?: number | null;
}) => {
  const normalized = normalizePhilTokenUsage(usage);
  if (!normalized || normalized.totalTokens <= 0) return;
  const cost = Number.isFinite(costUsd) ? Math.max(0, costUsd as number) : 0;

  const { error } = await supabase.rpc('record_nonprofit_ai_token_usage', {
    np_id: nonprofitId,
    prompt_token_delta: normalized.promptTokens,
    completion_token_delta: normalized.completionTokens,
    total_token_delta: normalized.totalTokens,
    request_delta: 1,
    happened_at: happenedAt || new Date().toISOString(),
    cost_usd_delta: Number(cost.toFixed(6)),
  });

  if (error) {
    console.warn('[phil-usage] Failed to persist monthly token usage:', error.message);
  }
};
