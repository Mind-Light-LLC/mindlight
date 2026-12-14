/**
 * The one POST every Claude call makes, to the one place it may go: Amazon
 * Bedrock InvokeModel in Mind Light's AWS account, SigV4-signed, on a US
 * cross-region inference profile (modelIds.ts).
 *
 * There is no direct Anthropic path. Nothing here can reach an external vendor
 * host, and AWS runs the model on Bedrock where Anthropic has no access to
 * prompts or outputs, which is the only way nonprofit data may reach a Claude
 * model (decided 2026-11-10).
 *
 * FAILS CLOSED. Without AWS credentials and a US region nothing is sent and the
 * call gets a typed 401. A model with no exact US profile, or a non-US profile
 * prefix, gets a typed 400. `isBedrockConfigured` lets a caller halt or skip
 * before it builds a request at all.
 *
 * What Bedrock changes, all verified live against us-west-2 on 2026-10-03
 * (supabase/functions/tests/bedrock-transport.test.ts pins the rewrite):
 *   - `model` leaves the body and becomes the inference-profile id in the URL
 *     (Bedrock rejects an Anthropic model name in the body).
 *   - `stream` leaves the body ("stream: Extra inputs are not permitted") and
 *     selects `invoke-with-response-stream`, whose binary event stream is
 *     re-emitted as Anthropic SSE so the existing parser runs unchanged.
 *   - `anthropic_version: bedrock-2023-05-31` is added, and betas ride in the body.
 *   - `metadata.user_id`, `cache_control`, tools and tool_choice pass through.
 * The response body is the same Anthropic Messages JSON, so no caller parses
 * anything new.
 *
 * COMPAT SHIM `bedrock-anthropic-transport` (scripts/audit/shim_registry.json).
 * Model compat (anthropicModelCompat.ts) is applied here, once, for the model
 * that actually runs, which is a recorded fallback when the account cannot run
 * the one asked for.
 */

import {
  isProgressNotesDisplayEnabled,
  THINKING_DISPLAY_UPDATES_BETA,
} from '../philV3/progressNotes.ts';
import { applyModelCompat } from '../anthropicModelCompat.ts';
import { type EnvGetter, resolveBedrockModel } from './modelIds.ts';
import { eventStreamToSse } from './eventStream.ts';
import { type AwsCredentials, signRequest } from './sigv4.ts';

export type { EnvGetter };

const BEDROCK_ANTHROPIC_VERSION = 'bedrock-2023-05-31';
/** A commercial US region (`us-west-2`). GovCloud and every non-US region are refused. */
const US_REGION = /^us-[a-z]+-\d$/;

export interface AnthropicPostInit {
  /**
   * Ignored, and optional so existing call sites compile unchanged. Bedrock
   * signs with AWS credentials; no Anthropic API key is sent anywhere.
   */
  apiKey?: string;
  /** The Messages body exactly as the call site builds it, `model` included. */
  body: Record<string, unknown>;
  signal?: AbortSignal;
  env?: EnvGetter;
  /** Test seam. */
  fetchImpl?: typeof fetch;
  /** Test seam for a deterministic signature. */
  now?: () => Date;
}

/**
 * Reads Deno.env, and reads "unset" where env access is not permitted (a test
 * run without --allow-env), which leaves Bedrock unconfigured: the closed side.
 */
const defaultEnv: EnvGetter = (key) => {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
};

const read = (env: EnvGetter, key: string): string => (env(key) ?? '').trim();

interface BedrockConfig {
  credentials: AwsCredentials;
  region: string;
}

/** The signing config, or the reason there is none. Never echoes a credential. */
function bedrockConfig(env: EnvGetter): BedrockConfig | string {
  const accessKeyId = read(env, 'AWS_ACCESS_KEY_ID');
  const secretAccessKey = read(env, 'AWS_SECRET_ACCESS_KEY');
  if (!accessKeyId || !secretAccessKey) {
    return 'no AWS credentials (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY)';
  }
  const region = read(env, 'AWS_REGION') || read(env, 'AWS_DEFAULT_REGION');
  if (!region) return 'no AWS_REGION';
  if (!US_REGION.test(region)) return 'AWS_REGION is not a US commercial region';
  const sessionToken = read(env, 'AWS_SESSION_TOKEN');
  const credentials: AwsCredentials = sessionToken
    ? { accessKeyId, secretAccessKey, sessionToken }
    : { accessKeyId, secretAccessKey };
  return { credentials, region };
}

/**
 * True when a Claude call can be sent: AWS credentials and a US region are set.
 * Callers check this to halt or skip cleanly instead of building a request.
 */
export function isBedrockConfigured(env: EnvGetter = defaultEnv): boolean {
  return typeof bedrockConfig(env) !== 'string';
}

/** Stands in for an API key where call sites still check for one. Never sent. */
export const BEDROCK_CREDENTIAL_MARKER = 'bedrock-sigv4' as const;

/**
 * The value call sites treat as "the key": the marker when Bedrock is
 * configured, else empty, so each existing empty-key short-circuit now means
 * "Bedrock is not configured". The first argument is ignored; it stays so the
 * Phil provider's call compiles unchanged.
 */
export function anthropicCallCredential(_apiKey?: string, env: EnvGetter = defaultEnv): string {
  return isBedrockConfigured(env) ? BEDROCK_CREDENTIAL_MARKER : '';
}

/** A typed failure the call sites already handle as a non-OK HTTP response. */
function failure(status: number, type: string, message: string): Response {
  return new Response(JSON.stringify({ type: 'error', error: { type, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** True when the shaped body asks for `display: "updates"` (progressNotes.ts). */
function wantsDisplayUpdatesBeta(body: Record<string, unknown>): boolean {
  const thinking = body.thinking as { display?: unknown } | undefined;
  return typeof thinking === 'object' && thinking !== null && thinking.display === 'updates';
}

/**
 * POST a Messages request to Bedrock. Rejects only where `fetch` itself would
 * (network failure, abort), so each call site keeps its existing try/catch and
 * non-OK handling; every refusal comes back as a typed non-OK response.
 */
export async function postAnthropicMessages(init: AnthropicPostInit): Promise<Response> {
  const env = init.env ?? defaultEnv;
  const config = bedrockConfig(env);
  if (typeof config === 'string') {
    return failure(401, 'authentication_error', `Bedrock is not configured: ${config}`);
  }
  const { model: requested, stream } = init.body;
  if (typeof requested !== 'string' || requested.trim() === '') {
    return failure(400, 'invalid_request_error', 'Bedrock transport needs a model id');
  }
  const model = resolveBedrockModel(requested, env);
  if (!model.ok) return failure(400, 'invalid_request_error', model.reason);
  const rest = applyModelCompat(
    { ...init.body, model: model.effective },
    { progressNotes: isProgressNotesDisplayEnabled(env) },
  );
  // Bedrock takes betas in the body rather than as a header.
  if (wantsDisplayUpdatesBeta(rest)) rest.anthropic_beta = [THINKING_DISPLAY_UPDATES_BETA];
  // Bedrock takes the model in the URL and rejects `stream` in the body.
  delete rest.model;
  delete rest.stream;
  const action = stream === true ? 'invoke-with-response-stream' : 'invoke';
  const url = new URL(
    `https://bedrock-runtime.${config.region}.amazonaws.com/model/${encodeURIComponent(model.profileId)}/${action}`,
  );
  const payload = JSON.stringify({ anthropic_version: BEDROCK_ANTHROPIC_VERSION, ...rest });
  const headers = await signRequest({
    method: 'POST',
    url,
    region: config.region,
    service: 'bedrock',
    body: payload,
    headers: {
      'content-type': 'application/json',
      accept: stream === true ? 'application/vnd.amazon.eventstream' : 'application/json',
    },
    credentials: config.credentials,
    now: (init.now ?? (() => new Date()))(),
  });
  const doFetch = init.fetchImpl ?? fetch;
  const response = await doFetch(url, {
    method: 'POST',
    headers,
    body: payload,
    signal: init.signal,
  });
  if (!response.ok || stream !== true || !response.body) return response;
  return new Response(eventStreamToSse(response.body), {
    status: response.status,
    headers: { 'content-type': 'text/event-stream' },
  });
}
