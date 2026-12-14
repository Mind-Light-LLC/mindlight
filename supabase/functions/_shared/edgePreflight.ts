// ===========================================================================
// EDGE SECRET PREFLIGHT (shared, runtime)
// ===========================================================================
// Runtime counterpart to scripts/tools/edge-secret-preflight.mjs (the human /
// CI go-live gate). WHY: today a function that is missing a launch-critical
// secret only discovers it at request time - a silent Stripe webhook rejection,
// a full signup lockout when the auth-email hook secret is absent, zero email
// deliveries, SMS failures. This lets a function assert, at boot, that every
// secret it depends on is present and fail fast with ONE aggregated error
// naming all of them, instead of dying one missing key at a time under load.
//
// SAFETY: presence only. This never reads, logs, or returns a secret VALUE. The
// only variables whose value it inspects are non-secret config - ENVIRONMENT
// (must equal "production") and PHIL_LLM_PROVIDER (selects which AWS LLM key is
// required). Keep the manifest below in lockstep with the REQUIRED / PROVIDER_KEY
// / WARNINGS lists in scripts/tools/edge-secret-preflight.mjs. Deno runtime.
// ===========================================================================

/** Non-secret env accessor. Defaults to Deno.env at call time. */
export type EnvLookup = (name: string) => string | undefined;

export interface RequiredSecret {
  readonly name: string;
  readonly why: string;
}

// -- Required launch-critical secrets (simple presence) -----------------------
// Mirror of REQUIRED in scripts/tools/edge-secret-preflight.mjs.
export const REQUIRED_EDGE_SECRETS: readonly RequiredSecret[] = [
  { name: 'SUPABASE_URL', why: 'service-role client bootstrap (every function)' },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', why: 'privileged DB access (every function)' },
  { name: 'STRIPE_SECRET_KEY', why: 'stripe-api charges / Connect payouts' },
  { name: 'STRIPE_WEBHOOK_SECRET', why: 'stripe-api webhook signature verification' },
  { name: 'RESEND_API_KEY', why: 'transactional email delivery' },
  { name: 'SEND_EMAIL_HOOK_SECRET', why: 'send-auth-email hook signature (signup / auth emails)' },
  { name: 'TWILIO_ACCOUNT_SID', why: 'sms-gateway authentication' },
  { name: 'TWILIO_AUTH_TOKEN', why: 'sms-gateway authentication' },
  { name: 'TWILIO_PHONE_NUMBER', why: 'sms-gateway from-number' },
];

// ENVIRONMENT is required AND its value must be "production" (checked specially).
export const ENVIRONMENT_VAR = 'ENVIRONMENT';
export const EXPECTED_ENVIRONMENT = 'production';

const REQUIRED_WHY_BY_NAME: ReadonlyMap<string, string> = new Map([
  ...REQUIRED_EDGE_SECRETS.map((entry): readonly [string, string] => [entry.name, entry.why]),
  [ENVIRONMENT_VAR, `must equal "${EXPECTED_ENVIRONMENT}"`],
]);

// AWS-only LLM provider key is resolved from PHIL_LLM_PROVIDER (default: gemma).
export const PROVIDER_KEY: Readonly<Record<string, string>> = {
  gemma: 'PHIL_OPENAI_API_KEY',
  gemma_vllm: 'PHIL_OPENAI_API_KEY',
  'gemma-31b': 'PHIL_OPENAI_API_KEY',
  vllm: 'PHIL_OPENAI_API_KEY',
  bedrock: 'AWS_ACCESS_KEY_ID',
};
export const DEFAULT_PROVIDER = 'gemma';

// -- Types --------------------------------------------------------------------
export interface PreflightMiss {
  /** The env var (or synthetic check id like "LLM provider key") that failed. */
  readonly name: string;
  /** Human-readable reason it failed (never contains a secret value). */
  readonly reason: string;
}

export interface PreflightResult {
  /** True when every required check passed. */
  readonly ok: boolean;
  /** Every failed check, in manifest order. Empty when ok. */
  readonly missing: readonly PreflightMiss[];
  /** The resolved LLM provider (lowercased), e.g. "gemma" or "bedrock". */
  readonly provider: string;
  /** The provider key name that was required, or null if provider unsupported. */
  readonly providerKey: string | null;
}

export interface PreflightOptions {
  /**
   * When true (default) ENVIRONMENT must be present AND equal "production".
   * Pass false for staging / preview boots that should still assert secrets.
   */
  readonly requireProduction?: boolean;
  /**
   * Restrict the check to this subset of required secret NAMES (plus the
   * ENVIRONMENT and provider-key checks, which always run). Use when a function
   * needs only some launch-critical secrets and should not fail on the rest.
   */
  readonly names?: readonly string[];
}

function defaultEnv(): EnvLookup {
  // Read lazily so this module can be imported in a non-Deno context (tests
  // pass an explicit lookup) without touching a possibly-absent global.
  const denoEnv = (globalThis as { Deno?: { env?: { get(n: string): string | undefined } } }).Deno
    ?.env;
  return (name: string) => denoEnv?.get(name);
}

function isPresent(env: EnvLookup, name: string): boolean {
  const v = env(name);
  return typeof v === 'string' && v.trim() !== '';
}

/**
 * Resolve which AWS LLM provider key is required from PHIL_LLM_PROVIDER. An
 * unrecognised provider yields key: null so the caller can flag it explicitly.
 */
export function resolveProviderKey(env: EnvLookup): { provider: string; key: string | null } {
  const provider = (env('PHIL_LLM_PROVIDER')?.trim() || DEFAULT_PROVIDER).toLowerCase();
  const key = PROVIDER_KEY[provider] ?? null;
  return { provider, key };
}

/**
 * Evaluate every required check against `env` (defaults to Deno.env). Pure and
 * side-effect free: no logging, no throwing, no secret values in the result.
 */
export function checkEdgeSecrets(
  env: EnvLookup = defaultEnv(),
  opts: PreflightOptions = {},
): PreflightResult {
  const requireProduction = opts.requireProduction ?? true;
  const filter = opts.names ? new Set(opts.names) : null;
  const missing: PreflightMiss[] = [];

  for (const { name, why } of REQUIRED_EDGE_SECRETS) {
    if (filter && !filter.has(name)) continue;
    if (!isPresent(env, name)) missing.push({ name, reason: `missing - ${why}` });
  }

  // ENVIRONMENT - presence + value must equal "production".
  if (!isPresent(env, ENVIRONMENT_VAR)) {
    missing.push({
      name: ENVIRONMENT_VAR,
      reason: `missing - must equal "${EXPECTED_ENVIRONMENT}"`,
    });
  } else if (requireProduction) {
    const val = env(ENVIRONMENT_VAR)?.trim();
    if (val !== EXPECTED_ENVIRONMENT) {
      missing.push({
        name: ENVIRONMENT_VAR,
        reason: `is "${val}" (expected "${EXPECTED_ENVIRONMENT}")`,
      });
    }
  }

  // LLM provider key - resolved from PHIL_LLM_PROVIDER.
  const { provider, key } = resolveProviderKey(env);
  if (!key) {
    missing.push({
      name: 'LLM provider key',
      reason: `unsupported PHIL_LLM_PROVIDER="${provider}" (use ${Object.keys(PROVIDER_KEY).join(' | ')})`,
    });
  } else if (!isPresent(env, key)) {
    missing.push({ name: key, reason: `missing - required for PHIL_LLM_PROVIDER=${provider}` });
  }

  return { ok: missing.length === 0, missing, provider, providerKey: key };
}

/** Thrown by {@link assertEdgeSecretsPresent} when a required secret is absent. */
export class EdgePreflightError extends Error {
  readonly missing: readonly PreflightMiss[];
  constructor(result: PreflightResult) {
    const lines = result.missing.map((m) => `  - ${m.name}: ${m.reason}`).join('\n');
    super(`Edge secret preflight failed (${result.missing.length} check(s)):\n${lines}`);
    this.name = 'EdgePreflightError';
    this.missing = result.missing;
  }
}

/**
 * Assert every required secret is present, throwing a single aggregated
 * {@link EdgePreflightError} that names ALL missing checks if not. Call once at
 * function boot (module load) or at the top of the request handler. Reads
 * Deno.env by default; pass an explicit lookup in tests.
 */
export function assertEdgeSecretsPresent(
  env: EnvLookup = defaultEnv(),
  opts: PreflightOptions = {},
): void {
  const result = checkEdgeSecrets(env, opts);
  if (!result.ok) throw new EdgePreflightError(result);
}

/**
 * Evaluate presence of an explicit per-function list of secret names against
 * `env` (defaults to Deno.env) without enforcing unrelated launch-wide keys.
 * Presence only: never reads, logs, or returns any secret value.
 */
export function checkRequiredSecrets(
  requiredSecrets: readonly string[],
  env: EnvLookup = defaultEnv(),
): PreflightResult {
  const missing: PreflightMiss[] = [];
  const seen = new Set<string>();

  for (const rawName of requiredSecrets) {
    const name = rawName.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (!isPresent(env, name)) {
      const why = REQUIRED_WHY_BY_NAME.get(name);
      missing.push({
        name,
        reason: why ? `missing - ${why}` : 'missing - required by function',
      });
    }
  }

  const { provider, key } = resolveProviderKey(env);
  return { ok: missing.length === 0, missing, provider, providerKey: key };
}

/**
 * Assert that every secret named in `requiredSecrets` is present and non-blank,
 * throwing a single aggregated {@link EdgePreflightError} if any are missing.
 */
export function assertRequiredSecretsPresent(
  requiredSecrets: readonly string[],
  env: EnvLookup = defaultEnv(),
): void {
  const result = checkRequiredSecrets(requiredSecrets, env);
  if (!result.ok) throw new EdgePreflightError(result);
}
