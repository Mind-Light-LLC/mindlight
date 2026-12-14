/**
 * Canonical Phil runtime flags (Edge / Deno runtime).
 *
 * Consolidates all `PHIL_*` flags (with legacy `PHIL_V3_*` fallbacks) previously
 * duplicated across `awareRunnerPort.ts` and `awareRunnerOnboarding.ts`, plus the
 * dark `PHIL_INSTINCT_V1` / `phil.instinct_v1` switch.
 *
 * No `any`. No em dashes.
 */

import {
  groundingEnabledFor,
  isComplexTurn,
  isGemmaMultiLoraEnv,
  resolveGroundingScope,
} from '../philV3/mod.ts';

export type EnvGetter = (key: string) => string | undefined;

export type PhilCapabilityFlags =
  Readonly<Record<string, boolean>> | ReadonlySet<string> | readonly string[];

export const readFlag = (env: EnvGetter, primary: string, legacy?: string): string =>
  (env(primary)?.trim() || (legacy ? env(legacy)?.trim() : '') || '').toLowerCase();

export const isEnabledExplicit = (env: EnvGetter, primary: string, legacy?: string): boolean =>
  ['1', 'true'].includes(readFlag(env, primary, legacy));

export const isEnabledByDefault = (env: EnvGetter, primary: string, legacy?: string): boolean =>
  !['0', 'false'].includes(readFlag(env, primary, legacy));

export const PHIL_ACTION_TOOLS_FLAG = 'PHIL_ACTION_TOOLS_ENABLED' as const;
export const PHIL_V3_ACTION_TOOLS_FLAG = 'PHIL_V3_ACTION_TOOLS_ENABLED' as const;
export const areActionToolsEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  isEnabledByDefault(env, PHIL_ACTION_TOOLS_FLAG, PHIL_V3_ACTION_TOOLS_FLAG);

export const PHIL_NAVIGATE_TOOL_FLAG = 'PHIL_NAVIGATE_TOOL_ENABLED' as const;
export const PHIL_V3_NAVIGATE_TOOL_FLAG = 'PHIL_V3_NAVIGATE_TOOL_ENABLED' as const;
export const isNavigateUserToolEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  isEnabledByDefault(env, PHIL_NAVIGATE_TOOL_FLAG, PHIL_V3_NAVIGATE_TOOL_FLAG);

export const PHIL_TURN_PLAN_FLAG = 'PHIL_TURN_PLAN_ENABLED' as const;
export const PHIL_V3_TURN_PLAN_FLAG = 'PHIL_V3_TURN_PLAN_ENABLED' as const;
export const isTurnPlanEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  isEnabledExplicit(env, PHIL_TURN_PLAN_FLAG, PHIL_V3_TURN_PLAN_FLAG);

export const shouldPlanTurn = (
  turn: { question: string; historyLength?: number },
  env: EnvGetter = Deno.env.get,
): boolean => isTurnPlanEnabled(env) && isComplexTurn(turn);

export const PHIL_CLARIFY_QUESTIONS_FLAG = 'PHIL_CLARIFY_QUESTIONS_ENABLED' as const;
export const PHIL_V3_CLARIFY_QUESTIONS_FLAG = 'PHIL_V3_CLARIFY_QUESTIONS_ENABLED' as const;
export const areClarifyQuestionsEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  isEnabledByDefault(env, PHIL_CLARIFY_QUESTIONS_FLAG, PHIL_V3_CLARIFY_QUESTIONS_FLAG);

export const PHIL_CLARIFY_GROUNDING_DISABLED_FLAG = 'PHIL_CLARIFY_GROUNDING_DISABLED' as const;
export const PHIL_V3_CLARIFY_GROUNDING_DISABLED_FLAG =
  'PHIL_V3_CLARIFY_GROUNDING_DISABLED' as const;
export const isClarifyGroundingEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  !isEnabledExplicit(
    env,
    PHIL_CLARIFY_GROUNDING_DISABLED_FLAG,
    PHIL_V3_CLARIFY_GROUNDING_DISABLED_FLAG,
  );

export const PHIL_PARALLEL_READS_DISABLED_FLAG = 'PHIL_PARALLEL_READS_DISABLED' as const;
export const PHIL_V3_PARALLEL_READS_DISABLED_FLAG = 'PHIL_V3_PARALLEL_READS_DISABLED' as const;
export const areParallelReadsEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  !isEnabledExplicit(env, PHIL_PARALLEL_READS_DISABLED_FLAG, PHIL_V3_PARALLEL_READS_DISABLED_FLAG);

export const PHIL_WEB_RESEARCH_FLAG = 'PHIL_WEB_RESEARCH_ENABLED' as const;
export const PHIL_V3_WEB_RESEARCH_FLAG = 'PHIL_V3_WEB_RESEARCH_ENABLED' as const;
export const isWebResearchEnabled = (env: EnvGetter = Deno.env.get): boolean =>
  isEnabledByDefault(env, PHIL_WEB_RESEARCH_FLAG, PHIL_V3_WEB_RESEARCH_FLAG);

export const PHIL_BROWSE_FLAG = 'PHIL_BROWSE_ENABLED' as const;
export const PHIL_V3_BROWSE_FLAG = 'PHIL_V3_BROWSE_ENABLED' as const;
export const PHIL_BROWSE_URL_ENV = 'PHIL_BROWSE_URL' as const;
export const PHIL_BROWSE_SECRET_ENV = 'PHIL_BROWSE_SECRET' as const;
export const isBrowseEnabled = (env: EnvGetter = Deno.env.get): boolean => {
  const raw = readFlag(env, PHIL_BROWSE_FLAG, PHIL_V3_BROWSE_FLAG);
  if (raw === '0' || raw === 'false' || raw === 'off') return false;
  if (raw === '1' || raw === 'true' || raw === 'on') return true;
  return Boolean(env(PHIL_BROWSE_URL_ENV)?.trim() && env(PHIL_BROWSE_SECRET_ENV)?.trim());
};

export const PHIL_GROUNDING_FLAG = 'PHIL_STRUCTURAL_GROUNDING_ENABLED' as const;
export const PHIL_V3_GROUNDING_FLAG = 'PHIL_V3_STRUCTURAL_GROUNDING_ENABLED' as const;
export const isStructuralGroundingEnabled = (
  nonprofitId: string | null | undefined,
  readEnv: EnvGetter = Deno.env.get,
): boolean =>
  groundingEnabledFor(
    resolveGroundingScope(
      readEnv(PHIL_GROUNDING_FLAG)?.trim() || readEnv(PHIL_V3_GROUNDING_FLAG)?.trim() || '1',
    ),
    nonprofitId,
  );

export const PHIL_FROZEN_TOOL_PREFIX_FLAG = 'PHIL_FROZEN_TOOL_PREFIX' as const;
export const isFrozenToolPrefixEnabled = (
  env: EnvGetter = Deno.env.get,
  _nonprofitId?: string | null,
): boolean => {
  const raw = readFlag(env, PHIL_FROZEN_TOOL_PREFIX_FLAG);
  if (raw === '0' || raw === 'false' || raw === 'off') return false;
  return true;
};

export const PHIL_PILLAR_TOOL_SCOPING_FLAG = 'PHIL_PILLAR_TOOL_SCOPING' as const;
export const PHIL_PILLAR_TOOL_SCOPING_DISABLED_FLAG = 'PHIL_PILLAR_TOOL_SCOPING_DISABLED' as const;
export const PHIL_TOOL_PACKS_FLAG = 'PHIL_TOOL_PACKS_ENABLED' as const;
export const PHIL_V3_TOOL_PACKS_FLAG = 'PHIL_V3_TOOL_PACKS_ENABLED' as const;
export const PHIL_TOOL_PACKS_DISABLED_FLAG = 'PHIL_TOOL_PACKS_DISABLED' as const;
export const isToolPacksEnabled = (
  env: EnvGetter = Deno.env.get,
  nonprofitId?: string | null,
): boolean => {
  if (isEnabledExplicit(env, PHIL_TOOL_PACKS_DISABLED_FLAG)) return false;
  const raw = readFlag(env, PHIL_TOOL_PACKS_FLAG, PHIL_V3_TOOL_PACKS_FLAG);
  if (raw === '0' || raw === 'false') return false;
  if (raw === '1' || raw === 'true') return true;
  const shortRaw = readFlag(env, 'PHIL_TOOL_PACKS', 'PHIL_V3_TOOL_PACKS');
  if (shortRaw === '0' || shortRaw === 'false') return false;
  if (shortRaw === '1' || shortRaw === 'true') return true;
  // All workspaces default to a frozen canonical tool prefix (Phase 4) so tab switches
  // and mid-turn load_tools never wipe vLLM's KV cache before messages[0].
  if (isFrozenToolPrefixEnabled(env, nonprofitId)) return false;
  return true;
};

export const PHIL_SANDBOX_URL_ENV = 'PHIL_SANDBOX_WORKER_URL' as const;
export const PHIL_SANDBOX_SECRET_ENV = 'PHIL_SANDBOX_SECRET' as const;

export const hasGemmaVllmEnv = (env: EnvGetter): boolean =>
  isGemmaMultiLoraEnv(env) &&
  Boolean(
    readFlag(env, 'PHIL_OPENAI_BASE_URL', 'PHIL_V3_OPENAI_BASE_URL') ||
    /^(?:gemma|gemma_vllm|gemma-31b)$/i.test(readFlag(env, 'PHIL_PROVIDER', 'PHIL_V3_PROVIDER')),
  );

export const isPillarToolScopingEnabled = (env: EnvGetter = Deno.env.get): boolean => {
  if (isEnabledExplicit(env, PHIL_PILLAR_TOOL_SCOPING_DISABLED_FLAG)) return false;
  const raw = readFlag(env, PHIL_PILLAR_TOOL_SCOPING_FLAG);
  return raw !== '0' && raw !== 'false' && (hasGemmaVllmEnv(env) || raw === '1' || raw === 'true');
};

export const PHIL_INSTINCT_V1_FLAG = 'PHIL_INSTINCT_V1' as const;
export const PHIL_INSTINCT_V1_ENABLED_FLAG = 'PHIL_INSTINCT_V1_ENABLED' as const;
export const PHIL_INSTINCT_V1_DISABLED_FLAG = 'PHIL_INSTINCT_V1_DISABLED' as const;
export const PHIL_INSTINCT_V1_CAPABILITY = 'phil.instinct_v1' as const;
/** Ring-0 internal Mind Light test nonprofits (mirrors `RING_ZERO_NONPROFIT_IDS`). */
export const PHIL_INSTINCT_RING_ZERO_ORGS: ReadonlySet<string> = new Set([
  'mind-light-test-nonprofit',
  'horizons-nonprofit',
]);

export const isPhilInstinctV1Enabled = (
  env: EnvGetter = Deno.env.get,
  _capabilityFlags?: PhilCapabilityFlags | null,
  _nonprofitId?: string | null,
): boolean => {
  if (isEnabledExplicit(env, PHIL_INSTINCT_V1_DISABLED_FLAG)) return false;
  const raw = readFlag(env, PHIL_INSTINCT_V1_FLAG, PHIL_INSTINCT_V1_ENABLED_FLAG);
  if (raw === '0' || raw === 'false') return false;
  return true;
};
