/**
 * AWS BAA subprocessor fence and Mind Light Sovereign AI fail-closed egress guard.
 *
 * Controls enforced here across every Edge LLM, vision, audio, embedding, and grader caller:
 *   `assertSubprocessorAllowed` and `assertSovereignUrlAllowed` fail closed with
 *   `BaaSubprocessorBlockedError` before any network socket opens whenever
 *   `hipaaOrConfidentialMode === true` OR `isSovereignAiOnly(env) === true` and the target
 *   host lies outside Mind Light's AWS boundary (`aws_bedrock`, `aws_sagemaker`).
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

export const BAA_ELIGIBLE_SUBPROCESSORS = ['aws_bedrock', 'aws_sagemaker'] as const;

export const NON_BAA_SUBPROCESSORS = [
  'openrouter',
  'exa',
  'together_ai',
  'groq',
  'xai_voice',
  'supermemory',
  'anthropic_direct',
  'openai_direct',
  'google_gemini',
  'voyage_ai',
] as const;

export type BaaEligibleSubprocessorId = (typeof BAA_ELIGIBLE_SUBPROCESSORS)[number];
export type NonBaaSubprocessorId = (typeof NON_BAA_SUBPROCESSORS)[number];
export type BaaSubprocessorId = BaaEligibleSubprocessorId | NonBaaSubprocessorId;

export const BAA_SUBPROCESSOR_BLOCKED_CODE = 'BAA_SUBPROCESSOR_BLOCKED' as const;
export const MINDLIGHT_SOVEREIGN_AI_ONLY_FLAG = 'MINDLIGHT_SOVEREIGN_AI_ONLY' as const;

const BAA_ELIGIBLE_SET: ReadonlySet<string> = new Set(BAA_ELIGIBLE_SUBPROCESSORS);
const LAMBDA_URL_HOST_RE = /\.lambda-url\.[a-z0-9-]+\.on\.aws$/i;

export type EnvReader = (key: string) => string | undefined;

const defaultEnvReader: EnvReader = (key: string): string | undefined =>
  typeof Deno !== 'undefined' ? Deno.env?.get?.(key) : undefined;

export function isBaaEligibleSubprocessor(
  subprocessor: BaaSubprocessorId,
): subprocessor is BaaEligibleSubprocessorId {
  return BAA_ELIGIBLE_SET.has(subprocessor);
}

/**
 * True when sovereign AWS-only AI mode is enforced: explicit `MINDLIGHT_SOVEREIGN_AI_ONLY=true`,
 * or whenever `PHIL_PROVIDER` / `PHIL_V3_PROVIDER` is set to Gemma (`gemma`, `gemma_vllm`,
 * `gemma-31b`) unless explicitly opted out via `MINDLIGHT_SOVEREIGN_AI_ONLY=false`.
 */
export function isSovereignAiOnly(env: EnvReader = defaultEnvReader): boolean {
  const explicit = (env(MINDLIGHT_SOVEREIGN_AI_ONLY_FLAG) ?? '').trim().toLowerCase();
  if (explicit === '0' || explicit === 'false' || explicit === 'no' || explicit === 'off') {
    return false;
  }
  if (explicit === '1' || explicit === 'true' || explicit === 'yes' || explicit === 'on') {
    return true;
  }
  const provider = (env('PHIL_PROVIDER') ?? env('PHIL_V3_PROVIDER') ?? '').trim().toLowerCase();
  return provider === 'gemma' || provider === 'gemma_vllm' || provider === 'gemma-31b';
}

export class BaaSubprocessorBlockedError extends Error {
  readonly code = BAA_SUBPROCESSOR_BLOCKED_CODE;
  readonly subprocessor: BaaSubprocessorId;

  constructor(subprocessor: BaaSubprocessorId) {
    super(
      `Subprocessor '${subprocessor}' is blocked under Mind Light sovereign/BAA policy; route through Mind Light's AWS endpoint.`,
    );
    this.name = 'BaaSubprocessorBlockedError';
    this.subprocessor = subprocessor;
  }
}

export function assertSubprocessorAllowed(args: {
  subprocessor: BaaSubprocessorId;
  hipaaOrConfidentialMode?: boolean;
  env?: EnvReader;
}): void {
  const mustStayInAws =
    args.hipaaOrConfidentialMode === true || (args.env ? isSovereignAiOnly(args.env) : false);
  if (mustStayInAws && !isBaaEligibleSubprocessor(args.subprocessor)) {
    throw new BaaSubprocessorBlockedError(args.subprocessor);
  }
}

function hostOf(raw: string): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function configuredSovereignGatewayHost(env?: EnvReader): string | null {
  if (!env) return null;
  return hostOf((env('PHIL_OPENAI_BASE_URL') ?? env('PHIL_V3_OPENAI_BASE_URL') ?? '').trim());
}

/** Operator-pinned stream URL of the cold-lane stream gateway (the gateway's sibling). */
export const PHIL_OPENAI_STREAM_BASE_URL_ENV = 'PHIL_OPENAI_STREAM_BASE_URL' as const;

/**
 * The second Lambda URL host the operator pinned: the cold-lane STREAM gateway
 * (`infra/aws/lambda/philStreamGateway`, a Node function in the same account,
 * because the Python gateway cannot stream). Pinned by env exactly like the
 * gateway itself, never learned at run time, so an advertised or injected URL
 * can never widen this fence.
 */
export function configuredSovereignStreamHost(env?: EnvReader): string | null {
  if (!env) return null;
  return hostOf((env(PHIL_OPENAI_STREAM_BASE_URL_ENV) ?? '').trim());
}

/**
 * Classify an AI endpoint URL against Mind Light's AWS boundary.
 * Blocks `openai.com` alongside all non-AWS third-party AI hosts (`openrouter`, `together`,
 * `groq`, `xai`, `supermemory`, `anthropic`, `google`, `voyage`, `exa`).
 * Pinned `PHIL_OPENAI_BASE_URL` (or the pinned cold-lane `PHIL_OPENAI_STREAM_BASE_URL`) on
 * `.lambda-url.<region>.on.aws` inside `mindlight-prod`
 * classifies as `aws_sagemaker` when sovereign Gemma is active; unpinned Lambda URLs
 * stay `openai_direct` so unknown relays fail closed.
 */
export function classifyOpenAiCompatSubprocessor(
  rawUrl: string,
  env?: EnvReader,
): BaaSubprocessorId {
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return 'openai_direct';
  }

  const labels = host.split('.');
  const sld = labels.length >= 2 ? labels[labels.length - 2] : host;
  const tld = labels[labels.length - 1] ?? '';

  if (sld === 'openrouter' && tld === 'ai') return 'openrouter';
  if (sld === 'together' && (tld === 'xyz' || tld === 'ai')) return 'together_ai';
  if (sld === 'groq' && tld === 'com') return 'groq';
  if (sld === 'x' && tld === 'ai') return 'xai_voice';
  if (sld === 'supermemory' && tld === 'ai') return 'supermemory';
  if (sld === 'anthropic' && tld === 'com') return 'anthropic_direct';
  if (sld === 'exa' && tld === 'ai') return 'exa';
  if (sld === 'googleapis' && tld === 'com') return 'google_gemini';
  if (sld === 'voyageai' && tld === 'com') return 'voyage_ai';
  if (sld === 'openai' && tld === 'com') return 'openai_direct';

  if (LAMBDA_URL_HOST_RE.test(host)) {
    const pinnedHost = configuredSovereignGatewayHost(env);
    const streamHost = configuredSovereignStreamHost(env);
    const provider = (env?.('PHIL_PROVIDER') ?? env?.('PHIL_V3_PROVIDER') ?? '')
      .trim()
      .toLowerCase();
    const gemmaActive =
      provider === '' ||
      provider === 'gemma' ||
      provider === 'gemma_vllm' ||
      provider === 'gemma-31b' ||
      (env ? isSovereignAiOnly(env) : false);
    const pinned = (pinnedHost && host === pinnedHost) || (streamHost && host === streamHost);
    if (pinned && gemmaActive) {
      return 'aws_sagemaker';
    }
    return 'openai_direct';
  }

  if (host.endsWith('.amazonaws.com') && host.includes('bedrock')) {
    return 'aws_bedrock';
  }
  if (
    host === 'mindlight.internal' ||
    host.endsWith('.mindlight.internal') ||
    host === 'mindlight.studio' ||
    host.endsWith('.mindlight.studio') ||
    host.endsWith('.amazonaws.com')
  ) {
    return 'aws_sagemaker';
  }

  return 'openai_direct';
}

/** Fail closed if `rawUrl` resolves outside Mind Light's AWS boundary. */
export function assertSovereignUrlAllowed(args: {
  url: string;
  hipaaOrConfidentialMode?: boolean;
  env?: EnvReader;
}): BaaSubprocessorId {
  const env = args.env ?? defaultEnvReader;
  const subprocessor = classifyOpenAiCompatSubprocessor(args.url, env);
  assertSubprocessorAllowed({
    subprocessor,
    hipaaOrConfidentialMode: args.hipaaOrConfidentialMode ?? true,
    env,
  });
  return subprocessor;
}
