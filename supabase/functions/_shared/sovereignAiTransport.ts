/**
 * Canonical Sovereign AI Transport for Mind Light Edge Functions.
 *
 * Single router for every active text, structured JSON, vision/PDF multimodal,
 * audio transcription, and vector embedding call across the workspace and iMessage.
 * All requests route exclusively to Mind Light's self-hosted open-source stack in AWS
 * (`PHIL_OPENAI_BASE_URL` -> `phil-vllm-openai-gateway` -> `google/gemma-4-31B-it` + LoRAs
 * and `BAAI/bge-m3` 1024-dim embeddings) and pass `assertSovereignUrlAllowed` before opening
 * a network socket so organizational, donor, grant, and client data never leaves AWS.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import {
  assertSovereignUrlAllowed,
  classifyOpenAiCompatSubprocessor,
  type EnvReader,
  isBaaEligibleSubprocessor,
} from './baaSubprocessorFence.ts';
import { normalizePhilTokenUsage, type PhilTokenUsage } from './philTokenUsage.ts';
import {
  GEMMA4_V8_CANARY_NONPROFIT_ID,
  GEMMA4_V8_LORA_ADAPTERS,
  PHIL_GEMMA4_V8_MULTILORA_FLAG,
  isGemma4V8MultiLoraEnabledForOrg,
  resolveGemma4V8EndpointForOrg,
  resolveGemma4V8ModelId,
  type OrgFeatureFlagLookup,
  type ResolvedOrgSovereignEndpoint,
} from './sovereignGemma4V8Rollout.ts';

export {
  GEMMA4_V8_CANARY_NONPROFIT_ID,
  GEMMA4_V8_LORA_ADAPTERS,
  PHIL_GEMMA4_V8_MULTILORA_FLAG,
  isGemma4V8MultiLoraEnabledForOrg,
  resolveGemma4V8ModelId,
  type OrgFeatureFlagLookup,
  type ResolvedOrgSovereignEndpoint,
};

export const DEFAULT_SOVEREIGN_BASE_URL = 'https://sovereign-ai.mindlight.internal/v1' as const;
export const DEFAULT_SOVEREIGN_ROUTER_MODEL = 'phil-31b-router' as const;
export const DEFAULT_SOVEREIGN_BALANCED_MODEL = 'phil-31b-lam-ops' as const;
export const DEFAULT_SOVEREIGN_DRAFTER_MODEL = 'phil-31b-drafter' as const;
export const DEFAULT_SOVEREIGN_BASE_MODEL = 'google/gemma-4-31B-it' as const;
export const DEFAULT_SOVEREIGN_EMBED_MODEL = 'BAAI/bge-m3' as const;
export const DEFAULT_SOVEREIGN_EMBED_DIM = 1024 as const;

const defaultEnv: EnvReader = (key: string): string | undefined =>
  typeof Deno !== 'undefined' ? Deno.env?.get?.(key) : undefined;

const readFirst = (env: EnvReader, keys: readonly string[]): string => {
  for (const k of keys) {
    const v = env(k)?.trim();
    if (v) return v;
  }
  return '';
};

export interface SovereignEndpointConfig {
  baseUrl: string;
  apiKey: string;
}

function resolveConfiguredBaseUrl(env: EnvReader): string {
  return (
    readFirst(env, ['PHIL_OPENAI_BASE_URL', 'PHIL_V3_OPENAI_BASE_URL']) ||
    DEFAULT_SOVEREIGN_BASE_URL
  ).replace(/\/+$/, '');
}

/**
 * True when an AWS sovereign gateway credential is present.
 * `OPENAI_API_KEY` is accepted ONLY as a bearer-token fallback when the resolved
 * base URL lies inside Mind Light's AWS boundary.
 */
export function hasSovereignAiEnv(env: EnvReader = defaultEnv): boolean {
  if (readFirst(env, ['PHIL_OPENAI_API_KEY', 'PHIL_V3_OPENAI_API_KEY'])) {
    return true;
  }
  const fallback = env('OPENAI_API_KEY')?.trim() ?? '';
  if (!fallback) return false;
  const baseUrl = resolveConfiguredBaseUrl(env);
  return isBaaEligibleSubprocessor(
    classifyOpenAiCompatSubprocessor(`${baseUrl}/chat/completions`, env),
  );
}

/** Resolve the single AWS sovereign gateway URL and bearer key. */
export function resolveSovereignEndpoint(
  env: EnvReader = defaultEnv,
  explicitApiKey?: string,
): SovereignEndpointConfig {
  const baseUrl = resolveConfiguredBaseUrl(env);
  assertSovereignUrlAllowed({
    url: `${baseUrl}/chat/completions`,
    hipaaOrConfidentialMode: true,
    env,
  });
  const apiKey =
    (explicitApiKey ?? '').trim() ||
    readFirst(env, ['PHIL_OPENAI_API_KEY', 'PHIL_V3_OPENAI_API_KEY', 'OPENAI_API_KEY']);
  if (!apiKey) {
    throw new Error('PHIL_OPENAI_API_KEY is not configured for Mind Light sovereign AI inference.');
  }
  return { baseUrl, apiKey };
}

/**
 * Resolve the AWS sovereign gateway for a specific organization, applying the
 * `phil_gemma4_v8_multilora` per-org flag across resolved workspaces.
 */
export function resolveSovereignEndpointForOrg(args: {
  nonprofitId?: string | null;
  orgFeatureFlags?: OrgFeatureFlagLookup | null;
  env?: EnvReader;
  explicitApiKey?: string;
}): ResolvedOrgSovereignEndpoint {
  const env = args.env ?? defaultEnv;
  const fallback = resolveSovereignEndpoint(env, args.explicitApiKey);
  return resolveGemma4V8EndpointForOrg({
    nonprofitId: args.nonprofitId,
    orgFeatureFlags: args.orgFeatureFlags,
    env,
    explicitApiKey: args.explicitApiKey,
    fallbackBaseUrl: fallback.baseUrl,
    fallbackApiKey: fallback.apiKey,
  });
}

/** Map model overrides onto Mind Light's sovereign Gemma-4 31B tiers. */
export function normalizeSovereignModelId(
  requested: string | undefined,
  fallback: string = DEFAULT_SOVEREIGN_BALANCED_MODEL,
  env: EnvReader = defaultEnv,
): string {
  const raw = (requested ?? '').trim();
  if (!raw) {
    return readFirst(env, ['PHIL_MODEL_BALANCED', 'PHIL_V3_MODEL_BALANCED']) || fallback;
  }
  const lower = raw.toLowerCase();
  if (
    lower.startsWith('phil-31b-') ||
    lower === 'google/gemma-4-31b-it' ||
    lower.startsWith('baai/')
  ) {
    return raw;
  }
  if (lower.includes('haiku') || lower.includes('flash') || lower.includes('mini')) {
    return (
      readFirst(env, ['PHIL_MODEL_LIGHT', 'PHIL_V3_MODEL_LIGHT']) || DEFAULT_SOVEREIGN_ROUTER_MODEL
    );
  }
  if (lower.includes('opus') || lower.includes('pro') || lower.includes('drafter')) {
    return (
      readFirst(env, ['PHIL_MODEL_STRONG', 'PHIL_V3_MODEL_STRONG']) ||
      DEFAULT_SOVEREIGN_DRAFTER_MODEL
    );
  }
  return readFirst(env, ['PHIL_MODEL_BALANCED', 'PHIL_V3_MODEL_BALANCED']) || fallback;
}

export type SovereignMessagePart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: string } };

export type SovereignChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | SovereignMessagePart[];
};

export interface SovereignChatArgs {
  messages: SovereignChatMessage[];
  modelId?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  guidedJson?: Record<string, unknown>;
  hipaaOrConfidentialMode?: boolean;
  nonprofitId?: string | null;
  orgFeatureFlags?: OrgFeatureFlagLookup | null;
  apiKey?: string;
  env?: EnvReader;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface SovereignChatResult {
  text: string;
  model: string;
  usage: PhilTokenUsage | null;
  raw: unknown;
}

type WireChatResponse = {
  model?: string;
  choices?: Array<{
    message?: { content?: string | null };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: { message?: string; code?: string | number };
};

/** Extract printable UTF-8 / PDF literal strings from raw PDF bytes when sent inline. */
export function extractInlinePdfText(pdfBase64OrDataUrl: string, maxChars = 48_000): string {
  const b64 = pdfBase64OrDataUrl.includes(',')
    ? (pdfBase64OrDataUrl.split(',')[1] ?? '')
    : pdfBase64OrDataUrl;
  let bytes: Uint8Array;
  try {
    const bin = atob(b64.replace(/\s+/g, ''));
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  } catch {
    return '';
  }
  const latin1 = new TextDecoder('latin1').decode(
    bytes.subarray(0, Math.min(bytes.length, 4_000_000)),
  );
  const chunks: string[] = [];
  let total = 0;
  const push = (raw: string) => {
    const cleaned = raw
      .replace(/\\([()\\])/g, '$1')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      chunks.push(cleaned);
      total += cleaned.length;
    }
  };
  const parenRe = /\(([^()]{2,400})\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = parenRe.exec(latin1)) !== null && total < maxChars) {
    push(m[1]);
  }
  const arrayRe = /\[([^\]]{2,1200})\]\s*TJ/g;
  while ((m = arrayRe.exec(latin1)) !== null && total < maxChars) {
    const inner = m[1];
    const litRe = /\(([^()]{1,300})\)/g;
    let parts = '';
    let lm: RegExpExecArray | null;
    while ((lm = litRe.exec(inner)) !== null) parts += lm[1];
    if (parts) push(parts);
  }
  if (chunks.length === 0) {
    const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(
      bytes.subarray(0, Math.min(bytes.length, 512_000)),
    );
    const printable = utf8
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/[A-Za-z]{4,}/.test(printable)) return printable.slice(0, maxChars);
  }
  return chunks.join(' ').replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

/** Execute a chat/JSON/vision/audio completion against Mind Light's sovereign AWS vLLM gateway. */
export async function sovereignChatCompletion(
  args: SovereignChatArgs,
): Promise<SovereignChatResult> {
  const env = args.env ?? defaultEnv;
  const { baseUrl, apiKey, routedToGemma4V8 } = resolveSovereignEndpointForOrg({
    nonprofitId: args.nonprofitId,
    orgFeatureFlags: args.orgFeatureFlags,
    env,
    explicitApiKey: args.apiKey,
  });
  const url = `${baseUrl}/chat/completions`;
  assertSovereignUrlAllowed({
    url,
    hipaaOrConfidentialMode: args.hipaaOrConfidentialMode ?? true,
    env,
  });

  const standardModel = normalizeSovereignModelId(
    args.modelId,
    DEFAULT_SOVEREIGN_BALANCED_MODEL,
    env,
  );
  const model = resolveGemma4V8ModelId(args.modelId, standardModel, routedToGemma4V8);
  const body: Record<string, unknown> = {
    model,
    messages: args.messages,
    temperature: args.temperature ?? 0.2,
    max_tokens: args.maxOutputTokens ?? 2048,
  };
  if (args.jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  if (args.guidedJson) {
    body.guided_json = args.guidedJson;
  }

  const fetchFn = args.fetchImpl ?? globalThis.fetch;
  const init: RequestInit = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    ...(args.timeoutMs ? { signal: AbortSignal.timeout(args.timeoutMs) } : {}),
  };

  const resp = await fetchFn(url, init);
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(`Sovereign AI completion failed (${resp.status}): ${errBody.slice(0, 240)}`);
  }

  const data = (await resp.json()) as WireChatResponse;
  if (data.error) {
    throw new Error(
      `Sovereign AI upstream error (${data.error.code ?? 'unknown'}): ${data.error.message ?? 'unknown'}`,
    );
  }

  const text = (data.choices?.[0]?.message?.content ?? '').trim();
  const usage = normalizePhilTokenUsage({
    promptTokens: data.usage?.prompt_tokens,
    completionTokens: data.usage?.completion_tokens,
    totalTokens: data.usage?.total_tokens,
  });
  return { text, model: data.model ?? model, usage, raw: data };
}

/** Embed one or more texts via Mind Light's sovereign AWS `BAAI/bge-m3` endpoint. */
export async function sovereignEmbedTexts(args: {
  inputs: string[];
  model?: string;
  inputType?: 'document' | 'query';
  outputDimension?: number;
  hipaaOrConfidentialMode?: boolean;
  env?: EnvReader;
  fetchImpl?: typeof fetch;
}): Promise<{ vectors: number[][]; model: string }> {
  const env = args.env ?? defaultEnv;
  const { baseUrl, apiKey } = resolveSovereignEndpoint(env);
  const url = `${baseUrl}/embeddings`;
  assertSovereignUrlAllowed({
    url,
    hipaaOrConfidentialMode: args.hipaaOrConfidentialMode ?? true,
    env,
  });

  const model =
    args.model?.trim() || env('PHIL_EMBED_MODEL')?.trim() || DEFAULT_SOVEREIGN_EMBED_MODEL;
  const body: Record<string, unknown> = {
    model,
    input: args.inputs,
    input_type: args.inputType ?? 'document',
  };
  if (args.outputDimension) {
    body.output_dimension = args.outputDimension;
    body.dimensions = args.outputDimension;
  }

  const fetchFn = args.fetchImpl ?? globalThis.fetch;
  const resp = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Sovereign embedding request failed: ${resp.status} ${errText.slice(0, 200)}`);
  }

  const payload = (await resp.json()) as {
    data?: Array<{ embedding: number[]; index: number }>;
    model?: string;
  };
  const sorted = (payload.data ?? []).slice().sort((a, b) => a.index - b.index);
  return {
    vectors: sorted.map((d) => d.embedding),
    model: payload.model ?? model,
  };
}
