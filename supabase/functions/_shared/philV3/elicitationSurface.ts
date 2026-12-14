/**
 * The elicitation surface: what Phil is ACTUALLY running right now.
 *
 * WHY THIS EXISTS. Every behavior in Phil resolves through `Deno.env.get` at
 * request time, and edge deploys are manual because the deploy Action is
 * billing-dead. So the repo's belief about production is a claim, not a fact,
 * and it has been wrong: on 2026-07-30 two tool modules existed only on the
 * `release` trunk while `main` was the deployed tree.
 *
 * That makes every capability number provisional. A routing score, a block-shape
 * pass rate, an answer-quality grade: each one is conditional on a model id, a
 * tool set, and a flag state that nothing records alongside the number. A score
 * that rises while the harness changed underneath is not evidence the agent
 * improved, and today there is no way to tell those two apart after the fact.
 *
 * This module makes the surface readable so an eval result can carry it, and so
 * "what is deployed" stops being a question that needs a redeploy to answer.
 *
 * SECRETS FAIL CLOSED. `PHIL_BROWSE_SECRET` is a credential and `PHIL_BROWSE_URL`
 * is infrastructure. Rather than enumerate what to hide, this module enumerates
 * what is safe to SHOW: a key absent from `VALUE_SAFE_KEYS` reports only whether
 * it is configured, never its value. A flag added later is therefore private by
 * default, and leaking one takes a deliberate edit to an allowlist rather than
 * an omission from a denylist.
 *
 * Pure. No I/O beyond the injected env reader. No `any`. No em dashes.
 */

import { modelForTier, providerIdFromEnv } from './providers/routing.ts';
import type { ProviderId } from './providers/types.ts';
import type { SkillTier } from './skills/types.ts';

/** Env reader seam, so tests inject a fake rather than mutating the process. */
export type SurfaceEnvGetter = (key: string) => string | undefined;

/**
 * Every `PHIL*` key the Phil runtime reads. Kept explicit rather than discovered,
 * because a surface report that silently omits a flag is worse than no report:
 * it reads as "this flag is not in play" when it may be deciding the turn.
 */
export const PHIL_RUNTIME_KEYS: readonly string[] = [
  'PHIL_ACTION_TOOLS_ENABLED',
  'PHIL_ASSIST_TIER',
  'PHIL_AWARE_DEFAULT_ENABLED',
  'PHIL_AWARE_LOOP_ENABLED',
  'PHIL_BROWSE_ENABLED',
  'PHIL_BROWSE_SECRET',
  'PHIL_BROWSE_URL',
  'PHIL_CLARIFY_GROUNDING_DISABLED',
  'PHIL_CLARIFY_QUESTIONS_ENABLED',
  'PHIL_GRANT_LEARNING_ENABLED',
  'PHIL_GRANT_LIVE_SCAN_ENABLED',
  'PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED',
  'PHIL_GRANT_SCAN_MODEL',
  'PHIL_MEMORY_RECALL_RANKING_ENABLED',
  'PHIL_MEMORY_W_IMPORTANCE',
  'PHIL_MEMORY_W_RECENCY',
  'PHIL_MEMORY_W_RELEVANCE',
  'PHIL_MODEL_BALANCED',
  'PHIL_MODEL_LIGHT',
  'PHIL_MODEL_STRONG',
  'PHIL_NAVIGATE_TOOL_ENABLED',
  'PHIL_PARALLEL_READS_DISABLED',
  'PHIL_PROVIDER',
  'PHIL_RUNTIME_ENABLED',
  'PHIL_SPECIALIST_TOOLS_ENABLED',
  'PHIL_STAGED_SPECIALIST_TOOLS_ENABLED',
  'PHIL_STRUCTURAL_GROUNDING_ENABLED',
  'PHIL_TURN_PLAN_ENABLED',
  'PHIL_WEB_RESEARCH_ENABLED',
  'PHIL_WEB_RESEARCH_MODEL',
  // WAVE4-COMPAT: remove in W4-C1
  'PHIL_V3_ACTION_TOOLS_ENABLED',
  'PHIL_V3_ASSIST_TIER',
  'PHIL_V3_AWARE_DEFAULT_ENABLED',
  'PHIL_V3_AWARE_LOOP_ENABLED',
  'PHIL_V3_BROWSE_ENABLED',
  'PHIL_V3_CLARIFY_GROUNDING_DISABLED',
  'PHIL_V3_CLARIFY_QUESTIONS_ENABLED',
  'PHIL_V3_MODEL_BALANCED',
  'PHIL_V3_MODEL_LIGHT',
  'PHIL_V3_MODEL_STRONG',
  'PHIL_V3_NAVIGATE_TOOL_ENABLED',
  'PHIL_V3_PARALLEL_READS_DISABLED',
  'PHIL_V3_PROVIDER',
  'PHIL_V3_RUNTIME_ENABLED',
  'PHIL_V3_SPECIALIST_TOOLS_ENABLED',
  'PHIL_V3_STAGED_SPECIALIST_TOOLS_ENABLED',
  'PHIL_V3_STRUCTURAL_GROUNDING_ENABLED',
  'PHIL_V3_TURN_PLAN_ENABLED',
  'PHIL_V3_WEB_RESEARCH_ENABLED',
  'PHIL_V3_WEB_RESEARCH_MODEL',
];

/**
 * Keys whose VALUE is safe to report: model ids, a tier name, and numeric
 * ranking weights. None is a credential and each one changes how a turn behaves,
 * so seeing the value is the whole point.
 *
 * Everything else, including every `*_ENABLED` toggle, reports as a boolean.
 * A toggle's resolved boolean IS its value, so nothing is lost.
 */
const VALUE_SAFE_KEYS: ReadonlySet<string> = new Set([
  'PHIL_ASSIST_TIER',
  'PHIL_GRANT_SCAN_MODEL',
  'PHIL_MODEL_BALANCED',
  'PHIL_MODEL_LIGHT',
  'PHIL_MODEL_STRONG',
  'PHIL_WEB_RESEARCH_MODEL',
  'PHIL_MEMORY_W_IMPORTANCE',
  'PHIL_MEMORY_W_RECENCY',
  'PHIL_MEMORY_W_RELEVANCE',
  // WAVE4-COMPAT: remove in W4-C1
  'PHIL_V3_ASSIST_TIER',
  'PHIL_V3_MODEL_BALANCED',
  'PHIL_V3_MODEL_LIGHT',
  'PHIL_V3_MODEL_STRONG',
  'PHIL_V3_WEB_RESEARCH_MODEL',
]);

/** How one key is reported. `value` is present only for value-safe keys. */
export interface SurfaceKeyReport {
  /** True when the key is set to a non-empty string. */
  configured: boolean;
  /**
   * Resolved value, for value-safe keys only. Absent (never null, never masked)
   * when the key is not on the allowlist, so a consumer cannot mistake a mask
   * for a real value.
   */
  value?: string;
  /** True when this key's value is deliberately withheld. */
  withheld?: true;
}

/** The full surface an eval run or a smoke should record beside its number. */
export interface ElicitationSurface {
  /** Active provider resolved from PHIL_PROVIDER. */
  provider: ProviderId;
  /** Resolved state of every runtime key, in `PHIL_RUNTIME_KEYS` order. */
  flags: Record<string, SurfaceKeyReport>;
  /** Model id per tier, AFTER env overrides and active provider are applied. */
  models: Record<string, string>;
  /** Deployed commit, when the deploy recorded one. */
  gitSha: string | null;
  /** Count of tools offered on a turn, when the caller knows it. */
  toolCount: number | null;
}

/** Report one key, defaulting to withheld. */
function reportKey(key: string, env: SurfaceEnvGetter): SurfaceKeyReport {
  const raw = env(key);
  const configured = typeof raw === 'string' && raw.trim() !== '';
  if (!VALUE_SAFE_KEYS.has(key)) return { configured, withheld: true };
  return configured ? { configured, value: (raw as string).trim() } : { configured };
}

/**
 * Resolve the tier model table through `modelForTier` from `routing.ts` so the
 * elicitation surface and the runtime provider factory cannot diverge.
 */
function resolveModels(env: SurfaceEnvGetter): Record<string, string> {
  const tiers: readonly SkillTier[] = ['light', 'balanced', 'strong'];
  const out: Record<string, string> = {};
  for (const tier of tiers) {
    out[tier] = modelForTier(tier, env);
  }
  return out;
}

/**
 * Build the surface. `toolCount` is passed in because only the turn knows it;
 * a health probe that does not run a turn reports null rather than guessing.
 * Pure given its env reader; never throws.
 */
export function buildElicitationSurface(
  env: SurfaceEnvGetter,
  toolCount: number | null = null,
): ElicitationSurface {
  const flags: Record<string, SurfaceKeyReport> = {};
  for (const key of PHIL_RUNTIME_KEYS) flags[key] = reportKey(key, env);

  const sha = env('DEPLOY_GIT_SHA') ?? env('GIT_SHA');
  return {
    provider: providerIdFromEnv(env),
    flags,
    models: resolveModels(env),
    gitSha: typeof sha === 'string' && sha.trim() !== '' ? sha.trim() : null,
    toolCount,
  };
}
