/**
 * Per-organization rollout gate for the Gemma 4 31B Multi-LoRA v8 vLLM endpoint
 * (`phil_gemma4_v8_multilora`, promoted to `ring_2` default-on across resolved
 * workspaces while honoring per-org `enabled = false` kill switches).
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import { assertSovereignUrlAllowed, type EnvReader } from './baaSubprocessorFence.ts';
import type { EdgeFeatureFlagKey } from './orgFeatureFlags/registry.ts';

export const PHIL_GEMMA4_V8_MULTILORA_FLAG = 'phil_gemma4_v8_multilora' as const;
export const GEMMA4_V8_CANARY_NONPROFIT_ID = 'mind-light-test-nonprofit' as const;

export const GEMMA4_V8_LORA_ADAPTERS = {
  router: 'phil_v7_router',
  lamOps: 'phil_v7_lam_ops',
  drafter: 'phil_v7_drafter',
} as const;

export type OrgFeatureFlagLookup = Readonly<Partial<Record<EdgeFeatureFlagKey, boolean>>>;

export interface Gemma4V8OrgGateArgs {
  nonprofitId?: string | null;
  orgFeatureFlags?: OrgFeatureFlagLookup | null;
}

/**
 * True when:
 *   1. `nonprofitId` is a non-empty resolved organization id, AND
 *   2. `phil_gemma4_v8_multilora` resolves `true` in `orgFeatureFlags` (default-on
 *      across `ring_2`, while honoring `enabled = false` per-org kill switches).
 *
 * Missing/unresolved organization ids and failed/missing flag reads fail closed to `false`.
 */
export function isGemma4V8MultiLoraEnabledForOrg(args: Gemma4V8OrgGateArgs): boolean {
  const trimmedOrg = typeof args.nonprofitId === 'string' ? args.nonprofitId.trim() : '';
  if (trimmedOrg.length === 0 || trimmedOrg === 'unclaimed-user-dashboard') {
    return false;
  }
  return args.orgFeatureFlags?.[PHIL_GEMMA4_V8_MULTILORA_FLAG] === true;
}

export interface ResolveGemma4V8EndpointArgs extends Gemma4V8OrgGateArgs {
  env: EnvReader;
  explicitApiKey?: string;
  fallbackBaseUrl: string;
  fallbackApiKey: string;
}

export interface ResolvedOrgSovereignEndpoint {
  baseUrl: string;
  apiKey: string;
  routedToGemma4V8: boolean;
}

/**
 * Resolve the sovereign vLLM endpoint for a specific organization.
 * Routes any resolved organization with `phil_gemma4_v8_multilora === true` to
 * `PHIL_GEMMA4_V8_OPENAI_BASE_URL` (if configured) after passing the sovereign BAA
 * URL fence; organizations with an explicit kill switch (`enabled = false`) or
 * unresolved context stay on the standard sovereign endpoint.
 */
export function resolveGemma4V8EndpointForOrg(
  args: ResolveGemma4V8EndpointArgs,
): ResolvedOrgSovereignEndpoint {
  if (!isGemma4V8MultiLoraEnabledForOrg(args)) {
    return {
      baseUrl: args.fallbackBaseUrl,
      apiKey: args.fallbackApiKey,
      routedToGemma4V8: false,
    };
  }

  const configuredV8BaseUrl = (args.env('PHIL_GEMMA4_V8_OPENAI_BASE_URL') ?? '').trim();
  const baseUrl = (configuredV8BaseUrl || args.fallbackBaseUrl).replace(/\/+$/, '');
  assertSovereignUrlAllowed({
    url: `${baseUrl}/chat/completions`,
    hipaaOrConfidentialMode: true,
    env: args.env,
  });

  const apiKey =
    (args.explicitApiKey ?? '').trim() ||
    (args.env('PHIL_GEMMA4_V8_OPENAI_API_KEY') ?? '').trim() ||
    args.fallbackApiKey;

  return {
    baseUrl,
    apiKey,
    routedToGemma4V8: true,
  };
}

const V8_ADAPTER_BY_STANDARD_MODEL: Readonly<Record<string, string>> = {
  'phil-31b-router': GEMMA4_V8_LORA_ADAPTERS.router,
  'phil-31b-lam-ops': GEMMA4_V8_LORA_ADAPTERS.lamOps,
  'phil-31b-drafter': GEMMA4_V8_LORA_ADAPTERS.drafter,
};

/**
 * Map a standard sovereign model id onto the promoted Gemma 4 31B Multi-LoRA v8
 * adapter name when `routedToGemma4V8` is true; otherwise return `standardModel`
 * unchanged.
 */
export function resolveGemma4V8ModelId(
  requested: string | undefined,
  standardModel: string,
  routedToGemma4V8: boolean,
): string {
  if (!routedToGemma4V8) return standardModel;
  const raw = (requested ?? '').trim();
  if (raw.startsWith('phil_v7_')) return raw;
  return V8_ADAPTER_BY_STANDARD_MODEL[standardModel] ?? standardModel;
}
