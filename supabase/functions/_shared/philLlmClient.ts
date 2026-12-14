import { isSovereignAiOnly } from './baaSubprocessorFence.ts';
import { createHaltedPhilLlmClient } from './philLlmHalted.ts';
import type { PhilLlmClient } from './philLlmTypes.ts';
import {
  createVllmPhilLlmClient,
  DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID,
  DEFAULT_PHIL_VLLM_MODEL_ID,
} from './philLlmVllm.ts';
import { resolvePhilOpenAiCompatApiKey } from './philV3/providers/openaiCompat.ts';
import { createNoopResearchBackend, type PhilResearchBackend } from './philResearchBackend.ts';

export { DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID, DEFAULT_PHIL_VLLM_MODEL_ID };

/**
 * Default ECONOMY-tier model per AWS provider, for background jobs (per-turn memory
 * capture, nightly consolidation, summarization, intent routing, and titles).
 * Override server-wide with `PHIL_LLM_ECONOMY_MODEL`. Never used for user-facing
 * chat turns.
 */
export const DEFAULT_PHIL_ECONOMY_MODEL_IDS: Readonly<Record<string, string>> = {
  gemma: DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID,
  gemma_vllm: DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID,
  'gemma-31b': DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID,
  vllm: DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID,
};

export type PhilInferenceBundle = {
  llm: PhilLlmClient;
  researchBackend: PhilResearchBackend;
  /** Always null under AWS-only sovereign inference. */
  geminiApiKey: string | null;
  provider: string;
  modelId: string;
};

function isGemmaVllmProviderAlias(provider: string): boolean {
  return (
    provider === 'gemma' ||
    provider === 'gemma_vllm' ||
    provider === 'gemma-31b' ||
    provider === 'vllm'
  );
}

/**
 * AWS-only LLM client for non-chat Edge side-doors.
 *
 * Kill switch:
 *   - PHIL_LLM_DISABLED=true -> returns halted client (graceful offline message)
 *
 * Default provider: `gemma` (Gemma 4 31B Multi-LoRA over Mind Light's AWS vLLM
 * OpenAI-compatible seam: `phil-31b-lam-ops` standard, `phil-31b-router` economy).
 * Legacy `PHIL_LLM_PROVIDER=anthropic` is retired and fails cleanly to halted.
 */
export function createPhilLlmClient(): PhilLlmClient {
  const { llm } = createPhilInferenceBundle();
  return llm;
}

export function createPhilResearchBackendFromEnv(): PhilResearchBackend {
  return createNoopResearchBackend();
}

function isPhilLlmDisabled(): boolean {
  return (Deno.env.get('PHIL_LLM_DISABLED') || '').trim().toLowerCase() === 'true';
}

export function createPhilInferenceBundle(): PhilInferenceBundle {
  return createTierInferenceBundle('standard');
}

/**
 * ECONOMY-tier bundle for background jobs (per-turn memory capture, nightly
 * consolidation, title generation, search intent routing). Identical provider
 * selection, kill switches, and fail-to-halted posture as the standard bundle;
 * only model resolution differs (`PHIL_LLM_ECONOMY_MODEL`, then per-provider
 * economy default). Never use for user-facing chat turns.
 */
export function createPhilEconomyInferenceBundle(): PhilInferenceBundle {
  return createTierInferenceBundle('economy');
}

type PhilInferenceTier = 'standard' | 'economy';

/** Model id for the tier: economy env override, economy default, standard chain. */
function resolveTierModelId(
  tier: PhilInferenceTier,
  provider: string,
  standardDefault: string,
): string {
  if (tier === 'economy') {
    return (
      Deno.env.get('PHIL_LLM_ECONOMY_MODEL')?.trim() ||
      DEFAULT_PHIL_ECONOMY_MODEL_IDS[provider] ||
      standardDefault
    );
  }
  return Deno.env.get('PHIL_LLM_MODEL')?.trim() || standardDefault;
}

function createTierInferenceBundle(tier: PhilInferenceTier): PhilInferenceBundle {
  if (isPhilLlmDisabled()) {
    const modelId = Deno.env.get('PHIL_LLM_MODEL')?.trim() || 'halted';
    return {
      llm: createHaltedPhilLlmClient('PHIL_LLM_DISABLED'),
      researchBackend: createNoopResearchBackend(),
      geminiApiKey: null,
      provider: 'halted',
      modelId,
    };
  }

  const rawProvider = (Deno.env.get('PHIL_LLM_PROVIDER') || '').trim().toLowerCase();
  const sovereignEnforced = isSovereignAiOnly((k) => Deno.env.get(k));
  const provider = sovereignEnforced ? 'gemma' : rawProvider || 'gemma';

  if (isGemmaVllmProviderAlias(provider)) {
    const modelId = resolveTierModelId(tier, 'gemma', DEFAULT_PHIL_VLLM_MODEL_ID);
    const openAiApiKey = resolvePhilOpenAiCompatApiKey((k) => Deno.env.get(k));
    if (!openAiApiKey) {
      return {
        llm: createHaltedPhilLlmClient('MISSING_OPENAI_KEY'),
        researchBackend: createNoopResearchBackend(),
        geminiApiKey: null,
        provider: 'halted',
        modelId: 'halted',
      };
    }
    return {
      llm: createVllmPhilLlmClient(modelId),
      researchBackend: createNoopResearchBackend(),
      geminiApiKey: null,
      provider: 'gemma',
      modelId,
    };
  }

  // Retired legacy provider: fail cleanly to halted rather than throwing.
  if (provider === 'anthropic') {
    return {
      llm: createHaltedPhilLlmClient('ANTHROPIC_RETIRED'),
      researchBackend: createNoopResearchBackend(),
      geminiApiKey: null,
      provider: 'halted',
      modelId: 'halted',
    };
  }

  throw new Error(`PHIL_LLM_PROVIDER="${provider}" is not supported. Use 'gemma' (default).`);
}
