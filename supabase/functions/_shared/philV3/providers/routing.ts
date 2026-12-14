/**
 * Phil provider routing (Edge / Deno runtime).
 *
 * The single place a model id literal appears for Phil's runtime tiers. A skill
 * declares a TIER (`light | balanced | strong`); routing resolves that tier to our
 * Gemma 4 31B Multi-LoRA model id by default (or the explicit OpenAI table when
 * `PHIL_PROVIDER=openai`) and constructs the OpenAI-compatible provider wrapped in
 * multi-layer resilience. The tier is a model-cost label and is NEVER connected to
 * a nonprofit's plan or trust.
 *
 * PROVIDER IS CONFIGURATION, NOT CODE. `PHIL_PROVIDER` defaults to our Gemma 4 31B
 * Multi-LoRA vLLM seam (`gemma` / `gemma_vllm` / `gemma-31b` or unset) and accepts
 * `openai` for an explicit OpenAI gateway sweep, read at CALL time so a swap is an
 * environment change with no deploy. `resolveProvider` is invoked per skill run and
 * nothing memoizes at module load.
 *
 * Upgrade safety: `modelForTier` resolves at CALL time, reading an optional env
 * override (`PHIL_MODEL_LIGHT` / `_BALANCED` / `_STRONG`) and falling back to
 * `DEFAULT_TIER_MODELS`.
 *
 * No cross-runtime import. No `any`.
 */

import type { SkillTier } from '../skills/types.ts';
import type { Provider, ProviderId } from './types.ts';
import { createOpenAiCompatProvider } from './openaiCompat.ts';
import { withProviderResilience } from './resilient.ts';

/** The tier-to-model id table shape. */
export interface TierModelTable {
  light: string;
  balanced: string;
  strong: string;
}

/**
 * Primary Gemma 4 31B Multi-LoRA tier table served over vLLM's OpenAI-compatible seam:
 *   light     phil-31b-router   Stage 1 constrained pillar + intent classification
 *   balanced  phil-31b-lam-ops  Operational grounded answers + typed LAM staging
 *   strong    phil-31b-drafter  Long-form LOIs, grant sections, appeals, stewardship
 *
 * BUMPING A MODEL HERE EXPIRES EVIDENCE ELSEWHERE. `scripts/audit/shim_registry.mjs`
 * reads this flat literal and marks every model-compensating shim verified against
 * an older id STALE. Keep this table flat (`tier: 'string'` with no nested braces)
 * so `scripts/audit/shimRegistryLib.mjs` parses it deterministically.
 */
export const DEFAULT_TIER_MODELS: TierModelTable = {
  light: 'phil-31b-router',
  balanced: 'phil-31b-lam-ops',
  strong: 'phil-31b-drafter',
};

/** Alias retained for callers referencing the Gemma 4 31B Multi-LoRA table by name. */
export const DEFAULT_GEMMA_31B_TIER_MODELS: TierModelTable = DEFAULT_TIER_MODELS;

/**
 * Explicit OpenAI tier table (`PHIL_PROVIDER=openai`). Kept separate from
 * `DEFAULT_TIER_MODELS` so `scripts/audit/shimRegistryLib.mjs` tracks the live
 * Gemma 4 31B Multi-LoRA tier table.
 */
export const DEFAULT_OPENAI_TIER_MODELS: TierModelTable = {
  light: 'gpt-5-mini',
  balanced: 'gpt-5.1',
  strong: 'gpt-5.2',
};

const GEMMA_PROVIDER_ALIASES: ReadonlySet<string> = new Set(['gemma', 'gemma_vllm', 'gemma-31b']);

/**
 * vLLM sampling temperature per tier for Gemma 4 31B Multi-LoRA:
 *   light     0     constrained Stage 1 pillar + intent classification
 *   balanced  0.5   operational grounded answers + natural teammate voice
 *   strong    0.65  long-form LOIs, grant sections, appeals, stewardship
 */
export const DEFAULT_GEMMA_TIER_TEMPERATURE: Readonly<Record<SkillTier, number>> = {
  light: 0,
  balanced: 0.5,
  strong: 0.65,
};

/**
 * Reasoning effort per tier, sent only when explicitly running `PHIL_PROVIDER=openai`.
 * Gemma 4 31B Multi-LoRA defaults to null so OpenAI `reasoning: { effort }` is not
 * injected onto the vLLM wire unless overridden via `PHIL_EFFORT_*`.
 */
export const DEFAULT_TIER_EFFORT: Readonly<Record<SkillTier, string>> = {
  light: 'low',
  balanced: 'high',
  strong: 'high',
};

/** Selects which model table the tiers resolve against. Unset defaults to Gemma 4 31B Multi-LoRA. */
export const PHIL_PROVIDER_FLAG = 'PHIL_PROVIDER' as const;
// WAVE4-COMPAT: remove in W4-C1 (live env fallback)
export const PHIL_V3_PROVIDER_FLAG = 'PHIL_V3_PROVIDER' as const;

/** Per-tier reasoning-effort override variable names (canonical PHIL_* first, legacy fallback second). */
const EFFORT_OVERRIDE_BY_TIER: Record<SkillTier, readonly [string, string]> = {
  light: ['PHIL_EFFORT_LIGHT', 'PHIL_V3_EFFORT_LIGHT'],
  balanced: ['PHIL_EFFORT_BALANCED', 'PHIL_V3_EFFORT_BALANCED'],
  strong: ['PHIL_EFFORT_STRONG', 'PHIL_V3_EFFORT_STRONG'],
};

/** Per-tier model-override variable names (canonical PHIL_* first, legacy fallback second). */
const ENV_OVERRIDE_BY_TIER: Record<SkillTier, readonly [string, string]> = {
  light: ['PHIL_MODEL_LIGHT', 'PHIL_V3_MODEL_LIGHT'],
  balanced: ['PHIL_MODEL_BALANCED', 'PHIL_V3_MODEL_BALANCED'],
  strong: ['PHIL_MODEL_STRONG', 'PHIL_V3_MODEL_STRONG'],
};

/** Env reader seam (tests inject a fake). Defaults to Deno.env.get. */
export type EnvGetter = (key: string) => string | undefined;

function readFirstNonEmpty(env: EnvGetter, keys: readonly string[]): string {
  for (const key of keys) {
    const val = (env(key) ?? '').trim();
    if (val.length > 0) return val;
  }
  return '';
}

/**
 * True when the active provider resolves to our Gemma 4 31B Multi-LoRA stack.
 * Unset, empty, and explicit Gemma aliases (`gemma`, `gemma_vllm`, `gemma-31b`)
 * all resolve true; only an explicit `'openai'` selects `DEFAULT_OPENAI_TIER_MODELS`.
 */
export function isGemmaMultiLoraEnv(env: EnvGetter = Deno.env.get): boolean {
  const raw = readFirstNonEmpty(env, [PHIL_PROVIDER_FLAG, PHIL_V3_PROVIDER_FLAG]).toLowerCase();
  if (raw === 'openai') return false;
  return raw.length === 0 || GEMMA_PROVIDER_ALIASES.has(raw) || raw !== 'openai';
}

/**
 * Resolve the wire adapter id at call time. All Phil runs speak the OpenAI-compatible
 * chat-completions seam (`createOpenAiCompatProvider`).
 */
export function providerIdFromEnv(_env: EnvGetter = Deno.env.get): ProviderId {
  return 'openai';
}

/**
 * Resolve the model id for a tier at call time. Reads the optional per-tier env
 * override first, then `DEFAULT_TIER_MODELS` (Gemma 4 31B Multi-LoRA) by default
 * or `DEFAULT_OPENAI_TIER_MODELS` when `PHIL_PROVIDER=openai`.
 */
export function modelForTier(tier: SkillTier, env: EnvGetter = Deno.env.get): string {
  const override = readFirstNonEmpty(env, ENV_OVERRIDE_BY_TIER[tier]);
  if (override.length > 0) return override;
  const table = isGemmaMultiLoraEnv(env) ? DEFAULT_TIER_MODELS : DEFAULT_OPENAI_TIER_MODELS;
  return table[tier];
}

/**
 * Reasoning effort for a tier, or null when the active stack does not use it.
 * Gemma 4 31B Multi-LoRA returns null unless `PHIL_EFFORT_*` is explicitly set;
 * explicit `PHIL_PROVIDER=openai` returns `DEFAULT_TIER_EFFORT[tier]`.
 */
export function effortForTier(tier: SkillTier, env: EnvGetter = Deno.env.get): string | null {
  const override = readFirstNonEmpty(env, EFFORT_OVERRIDE_BY_TIER[tier]);
  if (override.length > 0) return override;
  if (isGemmaMultiLoraEnv(env)) return null;
  return DEFAULT_TIER_EFFORT[tier] ?? null;
}

/**
 * Resolve the conservative single-step fallback for the strong tier (`strong -> balanced`).
 * Returns null for `balanced` or `light`, or when `strong` and `balanced` resolve to
 * the same model id.
 */
export function fallbackModelForStrongTier(
  model: string,
  env: EnvGetter = Deno.env.get,
): string | null {
  const strong = modelForTier('strong', env);
  if (model !== strong) return null;
  const balanced = modelForTier('balanced', env);
  return balanced !== strong ? balanced : null;
}

/**
 * Resolve the next accessible model layer for multi-layer resilience:
 * `strong -> balanced -> light`.
 * Returns null at the bottom (`light`) or when two layers resolve to the same id.
 */
export function fallbackModelForTier(model: string, env: EnvGetter = Deno.env.get): string | null {
  const strong = modelForTier('strong', env);
  const balanced = modelForTier('balanced', env);
  const light = modelForTier('light', env);
  if (model === strong) {
    if (balanced !== strong) return balanced;
    return light !== strong ? light : null;
  }
  if (model === balanced) {
    return light !== balanced ? light : null;
  }
  return null;
}

/**
 * Default sampling temperature for a tier on Gemma 4 31B Multi-LoRA, or
 * undefined when `PHIL_PROVIDER=openai` (where `effort` governs sampling).
 */
export function defaultTemperatureForTier(
  tier: SkillTier,
  env: EnvGetter = Deno.env.get,
): number | undefined {
  if (!isGemmaMultiLoraEnv(env)) return undefined;
  return DEFAULT_GEMMA_TIER_TEMPERATURE[tier];
}

/**
 * Resolve a concrete OpenAI-compatible provider for a skill's declared tier,
 * wrapped in bounded retry and multi-layer tier fallback resilience.
 */
export function resolveProvider(
  tier: SkillTier,
  _hint?: ProviderId,
  env: EnvGetter = Deno.env.get,
): Provider {
  const modelId = modelForTier(tier, env);
  const isGemmaProvider = isGemmaMultiLoraEnv(env);
  const base = createOpenAiCompatProvider({
    defaultModelId: modelId,
    effort: effortForTier(tier, env),
    ...(isGemmaProvider ? { defaultTemperature: defaultTemperatureForTier(tier, env) } : {}),
    env,
  });
  return withProviderResilience(base, {
    fallbackModelFor: (model) => fallbackModelForTier(model, env),
  });
}
