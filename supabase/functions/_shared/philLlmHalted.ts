/**
 * Halted LLM client — returns a graceful "Phil offline" message instead of
 * calling any external LLM provider.
 *
 * Activated when env var `PHIL_LLM_DISABLED=true` is set in Supabase secrets.
 * Use case: emergency stop during a security or provider migration.
 *
 * Behavior:
 *   - Implements the PhilLlmClient interface (drop-in for Anthropic/Gemini)
 *   - Returns user-friendly text + rawErrorCode `PHIL_HALTED:<reason>` so
 *     downstream code can detect and render a maintenance UI
 *   - Never calls any external service; zero network egress
 */

import type { LlmCompletionRequest, LlmCompletionResult, PhilLlmClient } from './philLlmTypes.ts';

export const PHIL_HALT_MESSAGE =
  'Phil is briefly offline while we complete a security upgrade to keep your data private. Please try again in a few minutes.';

export const PHIL_HALT_ERROR_PREFIX = 'PHIL_HALTED';

/**
 * True when the global Phil kill switch (`PHIL_LLM_DISABLED=true`) is set. The
 * single source of truth for the halt flag so every entry point (v3 chat,
 * phil-public, the v2 inference bundle) can short-circuit before any provider
 * call. Emergency stop for a cost or security incident.
 */
export function isPhilLlmDisabled(): boolean {
  return (Deno.env.get('PHIL_LLM_DISABLED') || '').trim().toLowerCase() === 'true';
}

const buildHaltResult = (modelId: string, reason: string): LlmCompletionResult => ({
  text: PHIL_HALT_MESSAGE,
  provider: 'halted',
  modelId,
  rawErrorCode: `${PHIL_HALT_ERROR_PREFIX}:${reason}`,
});

export function createHaltedPhilLlmClient(reason = 'env_flag'): PhilLlmClient {
  return {
    completeChat: async (request: LlmCompletionRequest) =>
      buildHaltResult(request.modelId || 'halted', reason),
    completeGeminiContents: async ({ modelId }) => buildHaltResult(modelId || 'halted', reason),
  };
}
