/**
 * Phil per-call LLM telemetry.
 *
 * Writes one row per LLM call to public.phil_llm_calls. The table holds NO
 * donor PII and NO prompt or response content. Only metadata: provider,
 * model, profile, duration, token counts, cost estimate, error bucket, and
 * a correlation id for cross-service tracing.
 *
 * Never throws. On insert failure, logs `[phil-llm-telemetry] insert failed`
 * with the correlation id and resolves. The host call sites do not need a
 * try/catch around recordLlmCall; the helper swallows so the chat path
 * stays the source of truth for the response.
 *
 * Cost is an estimate. The MODEL_PRICING map below has TIER-CONFIDENT
 * entries for Haiku (Anthropic) and Flash 2.5 (Gemini) and TODO-marked
 * entries for Sonnet, Opus, and Pro pending console verification. The
 * downstream column is named `cost_usd_estimate` (not `cost_usd`) to be
 * explicit about that.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { PhilErrorBucket } from './philLlmErrorBuckets.ts';
import { billedPromptEquivalent, CACHE_READ_MULTIPLIER } from './philCachePricing.ts';

export type LlmProvider = 'anthropic' | 'gemini' | 'openai';

export type ModelPricing = {
  /** USD per 1,000 input (prompt) tokens. */
  inputUsdPer1k: number;
  /** USD per 1,000 output (completion) tokens. */
  outputUsdPer1k: number;
  /**
   * Cache-read price as a multiple of the input rate, when the model departs
   * from the 0.1x in philCachePricing. Opus 5.5 reads at $0.20/MTok against a
   * $4 input rate, which is 0.05x.
   */
  cacheReadMultiplier?: number;
};

/**
 * Per-model price map.
 *
 * Confidence markers:
 *   - "TIER-CONFIDENT": matches the published per-tier price for the closest
 *     prior family (Haiku 3.5, Flash 2.5). Re-verify before invoice cycles.
 *   - "TODO confirm 2026-05-27 pricing": placeholder pending console check.
 */
export const MODEL_PRICING: Record<string, ModelPricing> = {
  // Anthropic. Verified against published model pricing 2026-07-10:
  // Haiku 4.5 $1/$5, Sonnet 4.6 $3/$15, Opus 4.8 $5/$25 per MTok.
  'claude-haiku-4-5': { inputUsdPer1k: 0.001, outputUsdPer1k: 0.005 },
  'claude-sonnet-4-6': { inputUsdPer1k: 0.003, outputUsdPer1k: 0.015 },
  'claude-opus-4-8': { inputUsdPer1k: 0.005, outputUsdPer1k: 0.025 },

  // Current Anthropic generation, added 2026-08-04 after prod telemetry showed
  // 4 grant_live_scan calls priced at $0 because the map had no Sonnet 5 entry.
  // Published rates: Sonnet 5 $3/$15, Opus 5 $5/$25, Fable 5 $10/$50 per MTok.
  // Sonnet 5 carries an introductory $2/$10 through 2026-08-31; the standard
  // rate is recorded on purpose, because a slight OVER-estimate during the
  // intro window is the safe direction for a number used to watch spend.
  'claude-sonnet-5': { inputUsdPer1k: 0.003, outputUsdPer1k: 0.015 },
  'claude-opus-5': { inputUsdPer1k: 0.005, outputUsdPer1k: 0.025 },
  'claude-fable-5': { inputUsdPer1k: 0.01, outputUsdPer1k: 0.05 },

  // The live balanced and strong tiers since the 2026-10-06 bump in routing.ts.
  // Until 2026-10-11 neither had a row, so every turn on them was charged at the
  // Sonnet 4.6 fallback: balanced ~1.5x too high, strong ~0.75x too low, and the
  // customer dollar quota metered off both. Published rates per MTok: Sonnet 5.5
  // $2/$10, cache reads $0.20 (the usual 0.1x); Opus 5.5 $4/$20, cache reads
  // $0.20 (0.05x, hence the override). Cache writes follow the standard
  // multipliers. The routing coverage test in phil-llm-telemetry.test.ts fails
  // the next bump that lands without a row here.
  'claude-sonnet-5-5': { inputUsdPer1k: 0.002, outputUsdPer1k: 0.01 },
  'claude-opus-5-5': { inputUsdPer1k: 0.004, outputUsdPer1k: 0.02, cacheReadMultiplier: 0.05 },

  // OpenAI, added 2026-08-28 with the openai-compat provider. WITHOUT these entries
  // every OpenAI call prices at $0 and under-reports spend in silence, which is exactly
  // what happened on 2026-08-04 when the map had no Sonnet 5 entry and 34 prod calls
  // reported zero cost.
  //
  // SOURCE, stated because this file has been wrong about prices before: read from
  // OpenRouter's live /api/v1/models on 2026-08-27, which is the gateway this repo can
  // query, NOT from OpenAI's own pricing page. Re-verify against OpenAI directly before
  // any invoice cycle or margin decision. Rates below are per MTok, halved into the
  // per-1k units this map uses: gpt-5-mini $0.25/$2, gpt-5.1 $1.25/$10,
  // gpt-5.2 and gpt-5.2-codex $1.75/$14.
  //
  // Reasoning tokens are billed at the OUTPUT rate and are already inside
  // `completion_tokens`, so a reasoning-heavy turn costs correctly here with no special
  // case. See readUsage in providers/openaiCompat.wire.ts.
  'gpt-5-mini': { inputUsdPer1k: 0.00025, outputUsdPer1k: 0.002 },
  'gpt-5.1': { inputUsdPer1k: 0.00125, outputUsdPer1k: 0.01 },
  'gpt-5.2': { inputUsdPer1k: 0.00175, outputUsdPer1k: 0.014 },
  'gpt-5.2-codex': { inputUsdPer1k: 0.00175, outputUsdPer1k: 0.014 },

  // Gemini
  // confident: published Gemini 2.5 Flash prices, re-verify before invoice
  // cycles.
  'gemini-2.5-flash': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  // TODO confirm 2026-05-27 pricing against Google AI Studio console.
  'gemini-2.5-pro': { inputUsdPer1k: 0.00125, outputUsdPer1k: 0.01 },
  // Gemma 4 31B Multi-LoRA live tiers + fallback profile defaults (treated as Flash-tier).
  'phil-31b-router': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  'phil-31b-lam-ops': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  'phil-31b-drafter': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  'gemma-4-31b-it': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  'gemma-4-26b-a4b-it': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  // Gemma 4 V4 serving gateway model IDs (philGemmaGateway, treated as Flash-tier).
  'phil-v4.0-gemma4-e4b': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
  'phil-v4.0-gemma4-e2b': { inputUsdPer1k: 0.0003, outputUsdPer1k: 0.0025 },
};

/**
 * Resolve pricing for a model id, tolerating a provider-qualified form.
 *
 * Some callers route through a gateway and report the model as
 * `anthropic/claude-sonnet-5` rather than the bare id. An exact-key lookup misses
 * that, prices the call at $0, and the only symptom is a console warning nobody
 * reads: on 2026-08-04 prod carried 34 such calls (231k tokens on `unknown`, 29k
 * on `anthropic/claude-sonnet-5`) all reporting zero cost.
 *
 * Only a single leading `provider/` segment is stripped, and only when the
 * remainder is a known key, so this never invents a price for a model the map
 * genuinely does not cover.
 */
export function resolveModelPricing(model: string): ModelPricing | undefined {
  const exact = MODEL_PRICING[model];
  if (exact) return exact;
  const slash = model.indexOf('/');
  if (slash > 0) return MODEL_PRICING[model.slice(slash + 1)];
  return undefined;
}

/**
 * The rate an unpriced model is charged at.
 *
 * Changed 2026-09-01, reversing "return 0, an honest under-report rather than a
 * guess". Zero stopped being honest the moment the monthly quota began metering
 * DOLLARS: an unpriced call is then a free call, and the models that arrive
 * unpriced are not exotic, they are our own specialist skills whose audit event
 * carries no model id (34 such calls in prod, 251k tokens, all recorded at
 * $0.00). A cap whose holes are free is a cap with a bypass.
 *
 * Sonnet is the fallback rather than the most expensive entry because every
 * observed unpriced call was in fact Sonnet: the price is missing, the model
 * usually is not. Over-charging a customer's allowance for OUR telemetry gap is
 * its own product harm, so the fallback estimates rather than punishes, and
 * logs loudly enough to be fixed at the source.
 */
export const UNPRICED_MODEL_FALLBACK_KEY = 'claude-sonnet-4-6';

function pricingOrFallback(model: string): ModelPricing {
  const pricing = resolveModelPricing(model);
  if (pricing) return pricing;
  console.warn(
    `[phil-llm-telemetry] no pricing for model ${model}; charging at ${UNPRICED_MODEL_FALLBACK_KEY} rates`,
  );
  return MODEL_PRICING[UNPRICED_MODEL_FALLBACK_KEY];
}

/**
 * Estimate cost in USD for a single completion. An uncovered model is priced at
 * the fallback rate above, never at zero.
 */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = pricingOrFallback(model);
  const inputCost = (inputTokens / 1000) * pricing.inputUsdPer1k;
  const outputCost = (outputTokens / 1000) * pricing.outputUsdPer1k;
  return Math.max(0, inputCost + outputCost);
}

/**
 * Cache-aware cost estimate. `inputTokens` is the TOTAL prompt volume; the
 * cached split bills at Anthropic's published multipliers: reads 0.1x, writes
 * 1.25x on the 5-minute cache and 2x on the 1-hour cache. The write multiplier
 * follows the LIVE TTL (`philCachePricing`) rather than the 1.25 literal this
 * function carried from 2026-08-04 to 2026-09-01, which under-reported every
 * write by 60% of its price for the whole week the 1h TTL was deployed.
 * Degenerates to `estimateCostUsd` when both cache counts are 0.
 */
export function estimateCostUsdCached(args: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}): number {
  const pricing = pricingOrFallback(args.model);
  // Reads are priced here rather than inside billedPromptEquivalent so a model
  // with its own read multiplier (Opus 5.5) is not billed at the shared 0.1x.
  const read = Math.max(0, args.cacheReadTokens);
  const billedPrompt =
    billedPromptEquivalent({
      promptTokens: args.inputTokens - read,
      cacheReadTokens: 0,
      cacheWriteTokens: args.cacheWriteTokens,
    }) +
    read * (pricing.cacheReadMultiplier ?? CACHE_READ_MULTIPLIER);
  const inputCost = (billedPrompt / 1000) * pricing.inputUsdPer1k;
  const outputCost = (Math.max(0, args.outputTokens) / 1000) * pricing.outputUsdPer1k;
  return Math.max(0, inputCost + outputCost);
}

export type RecordLlmCallInput = {
  admin: SupabaseClient;
  nonprofitId: string;
  userId: string | null;
  functionName: string;
  provider: LlmProvider;
  model: string;
  profile: string | null;
  durationMs: number;
  /** TOTAL prompt volume (uncached + cache writes + cache reads). */
  inputTokens: number;
  outputTokens: number;
  /** Prompt tokens served from the provider cache (billed ~0.1x input rate). */
  cacheReadTokens?: number;
  /** Prompt tokens written to the provider cache (billed ~1.25x input rate). */
  cacheWriteTokens?: number;
  errorBucket?: PhilErrorBucket | null;
  errorMessage?: string | null;
  correlationId: string | null;
};

/**
 * Insert one telemetry row. Best-effort. Never throws.
 */
export async function recordLlmCall(input: RecordLlmCallInput): Promise<void> {
  const totalTokens = Math.max(0, input.inputTokens) + Math.max(0, input.outputTokens);
  const costUsdEstimate = estimateCostUsdCached({
    model: input.model,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    cacheReadTokens: input.cacheReadTokens ?? 0,
    cacheWriteTokens: input.cacheWriteTokens ?? 0,
  });

  // Trim error_message to a sensible length to keep rows small and to avoid
  // accidentally storing very long stack traces. 4096 is a generous cap.
  const errorMessage = input.errorMessage ? input.errorMessage.slice(0, 4096) : null;

  try {
    const { error } = await input.admin.from('phil_llm_calls').insert({
      nonprofit_id: input.nonprofitId,
      user_id: input.userId,
      function_name: input.functionName,
      provider: input.provider,
      model: input.model,
      profile: input.profile,
      duration_ms: Math.max(0, Math.floor(input.durationMs)),
      input_tokens: Math.max(0, Math.floor(input.inputTokens)),
      output_tokens: Math.max(0, Math.floor(input.outputTokens)),
      total_tokens: totalTokens,
      // Store the split, not just its effect on cost. Folding it into
      // cost_usd_estimate alone made cache effectiveness unreadable: proving on
      // 2026-08-04 that caching cost 17% MORE than it saved required backing the
      // split out of the cost algebraically, which only works while MODEL_PRICING
      // is exact and covers the model. 0 is a measurement ("no cache activity"),
      // distinct from the NULL that pre-migration rows carry.
      cache_read_tokens: Math.max(0, Math.floor(input.cacheReadTokens ?? 0)),
      cache_write_tokens: Math.max(0, Math.floor(input.cacheWriteTokens ?? 0)),
      cost_usd_estimate: Number(costUsdEstimate.toFixed(6)),
      error_bucket: input.errorBucket ?? null,
      error_message: errorMessage,
      correlation_id: input.correlationId,
    });
    if (error) {
      console.error(
        `[phil-llm-telemetry] insert failed correlation_id=${input.correlationId ?? 'unknown'} message=${error.message}`,
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      `[phil-llm-telemetry] insert threw correlation_id=${input.correlationId ?? 'unknown'} message=${message}`,
    );
  }
}
