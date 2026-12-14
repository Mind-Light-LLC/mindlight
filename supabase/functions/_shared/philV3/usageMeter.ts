/**
 * Turn-scoped provider token usage metering (spine module).
 *
 * WHY: `envelope.meta.tokens` (and with it the audit trail's `metadata.tokens`
 * and the monthly rollup `nonprofit_ai_monthly_usage` the workspace usage bar
 * reads) was only populated when the routed skill explicitly captured usage in
 * its draft, and only `assist` does. Every other skill's turns recorded zero
 * tokens, so the billing meter undercounted real spend (July 2026 prod: 25
 * claimed turns, 4 with recorded tokens). Metering at the PROVIDER seam catches
 * every LLM call a turn makes, whichever skill (or assist handback) makes it.
 *
 * The wrapper preserves feature detection: an optional capability
 * (`generateWithTools`, `generateWithToolsStream`, `stream`, `cacheContext`) is
 * exposed on the wrapped provider ONLY when the base provider implements it,
 * because the aware loop feature-detects these methods before calling them.
 * `stream` chunks carry no usage, so that method is a plain passthrough.
 *
 * Consumed by `core.ts` only; one meter is created per `PhilCore.turn()` call
 * (the meter is turn state, never instance state: PhilCore is constructed once
 * per process).
 */

import type { GenerateUsage, Provider } from './providers/types.ts';

/** The meter's accumulated shape: the triple plus the optional cache split. */
export interface TurnUsageTotals {
  /** TOTAL prompt volume (uncached + cache writes + cache reads). */
  prompt: number;
  completion: number;
  total: number;
  /** Summed prompt tokens served from the provider cache (billed ~0.1x). */
  cacheRead?: number;
  /** Summed prompt tokens written to the provider cache (billed ~1.25x). */
  cacheWrite?: number;
}

/** Accumulates provider-reported usage across every LLM call in ONE turn. */
export interface TurnUsageMeter {
  /** Record one response's usage; undefined / non-positive reports are ignored. */
  add(usage: GenerateUsage | undefined): void;
  /** Accumulated totals, or null when no call reported usage this turn. */
  totals(): TurnUsageTotals | null;
}

export function createTurnUsageMeter(): TurnUsageMeter {
  let prompt = 0;
  let completion = 0;
  let total = 0;
  let cacheRead = 0;
  let cacheWrite = 0;
  let seen = false;
  return {
    add(usage: GenerateUsage | undefined): void {
      if (!usage) return;
      const p = Number.isFinite(usage.promptTokens) ? Math.max(usage.promptTokens, 0) : 0;
      const c = Number.isFinite(usage.completionTokens) ? Math.max(usage.completionTokens, 0) : 0;
      const t = Number.isFinite(usage.totalTokens) ? Math.max(usage.totalTokens, 0) : p + c;
      if (p <= 0 && c <= 0 && t <= 0) return;
      prompt += p;
      completion += c;
      total += t > 0 ? t : p + c;
      cacheRead += Number.isFinite(usage.cacheReadTokens)
        ? Math.max(usage.cacheReadTokens ?? 0, 0)
        : 0;
      cacheWrite += Number.isFinite(usage.cacheWriteTokens)
        ? Math.max(usage.cacheWriteTokens ?? 0, 0)
        : 0;
      seen = true;
    },
    totals(): TurnUsageTotals | null {
      if (!seen) return null;
      return {
        prompt,
        completion,
        total,
        ...(cacheRead > 0 ? { cacheRead } : {}),
        ...(cacheWrite > 0 ? { cacheWrite } : {}),
      };
    },
  };
}

/**
 * Wrap `base` so every usage-bearing response feeds `meter`. Identity (`id`)
 * and behavior are otherwise unchanged; responses pass through untouched.
 */
export function meterProvider(base: Provider, meter: TurnUsageMeter): Provider {
  const wrapped: Provider = {
    id: base.id,
    async generate(req) {
      const res = await base.generate(req);
      meter.add(res.usage);
      return res;
    },
  };
  if (base.generateWithTools) {
    const call = base.generateWithTools.bind(base);
    wrapped.generateWithTools = async (req) => {
      const res = await call(req);
      meter.add(res.usage);
      return res;
    };
  }
  if (base.generateWithToolsStream) {
    const call = base.generateWithToolsStream.bind(base);
    wrapped.generateWithToolsStream = async (req) => {
      const res = await call(req);
      meter.add(res.usage);
      return res;
    };
  }
  if (base.stream) wrapped.stream = base.stream.bind(base);
  if (base.cacheContext) wrapped.cacheContext = base.cacheContext.bind(base);
  return wrapped;
}
