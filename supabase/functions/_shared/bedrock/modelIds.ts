/**
 * Anthropic model name -> Amazon Bedrock US inference-profile id, as an exact
 * allowlist.
 *
 * Every Claude call leaves through Amazon Bedrock in Mind Light's AWS account
 * (anthropicTransport.ts). Phil's tier table (philV3/providers/routing.ts) and
 * every caller speak Anthropic model names (`claude-sonnet-4-6`); this file is
 * the one translation to the profile Bedrock invokes.
 *
 * EXACT. A model id is either listed in BEDROCK_PROFILES or refused before any
 * request is built. Nothing is guessed from a naming rule, and an unlisted id is
 * never swapped for "the nearest model of its line". Adding a model is one line
 * here, plus a fallback line and its shim entry if the account cannot run it.
 *
 * US ONLY. Every profile is a `us.` cross-region profile, which keeps inference
 * inside US regions. `BEDROCK_PROFILE_PREFIX` no longer selects anything: any
 * value other than `us` refuses every call, so a `global` profile (which routes
 * worldwide) can never be built. A raw Bedrock id from an operator override is
 * accepted only in the `us.anthropic.` form.
 *
 * FALLBACKS ARE RECORDED, NOT INFERRED. On 2026-10-05 the 4.5 and 4.6 families
 * answered InvokeModel on this account and Opus 4.8, Sonnet 5.5 and Opus 5.5
 * returned "not available". Each of those three runs a named, verified model
 * instead, with its own compat entry (`bedrock-fallback-*` in
 * scripts/audit/shim_registry.json). Profile ids pinned against
 * `aws bedrock list-inference-profiles` for account 284460774195, us-west-2, on
 * 2026-10-03. When AWS enables one of the three, name it in BEDROCK_EXTRA_MODELS
 * (a comma list, no deploy) to send the exact model, then delete its fallback
 * line and shim entry.
 */

/** Env reader seam (tests inject a fake). */
export type EnvGetter = (key: string) => string | undefined;

/** Read only to refuse a non-US value. It cannot widen where inference runs. */
const PROFILE_PREFIX_FLAG = 'BEDROCK_PROFILE_PREFIX';

/** Comma list of fallback models an operator has since verified on the account. */
const EXTRA_MODELS_FLAG = 'BEDROCK_EXTRA_MODELS';

/** Every Claude model id a caller requests, mapped to its US inference profile. */
const BEDROCK_PROFILES: Readonly<Record<string, string>> = {
  'claude-haiku-4-5': 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  'claude-haiku-4-5-20251001': 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  'claude-sonnet-4-6': 'us.anthropic.claude-sonnet-4-6',
  'claude-opus-4-6': 'us.anthropic.claude-opus-4-6-v1',
  'claude-opus-4-8': 'us.anthropic.claude-opus-4-8',
  'claude-sonnet-5-5': 'us.anthropic.claude-sonnet-5-5',
  'claude-opus-5-5': 'us.anthropic.claude-opus-5-5',
};

/** Listed models the account could not invoke (2026-10-05), and what runs instead. */
const BEDROCK_FALLBACKS: Readonly<Record<string, string>> = {
  'claude-opus-4-8': 'claude-opus-4-6',
  'claude-sonnet-5-5': 'claude-sonnet-4-6',
  'claude-opus-5-5': 'claude-opus-4-6',
};

/** A raw US profile id an operator named directly (a `PHIL_MODEL_*` override). */
const US_PROFILE_ID = /^us\.anthropic\.claude-[a-z0-9-]+(?:-v\d+(?::\d+)?)?$/;

/** A raw profile id in any non-US geography. Refused with its own reason. */
const NON_US_PROFILE_ID = /^(?:global|eu|apac|jp|au)\.anthropic\./i;

export type BedrockModel =
  | {
      ok: true;
      /** The model that runs, named so the compat layer can shape the body for it. */
      effective: string;
      /** The US inference-profile id that goes in the URL. */
      profileId: string;
    }
  | { ok: false; reason: string };

const refuse = (reason: string): BedrockModel => ({ ok: false, reason });

function operatorVerified(name: string, env: EnvGetter): boolean {
  return (env(EXTRA_MODELS_FLAG) ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .includes(name);
}

/**
 * Resolve a requested model to the exact US profile it runs on, or refuse it.
 * Never throws and never guesses: the caller turns a refusal into a typed error.
 */
export function resolveBedrockModel(model: string, env: EnvGetter): BedrockModel {
  const prefix = (env(PROFILE_PREFIX_FLAG) ?? '').trim().toLowerCase();
  if (prefix !== '' && prefix !== 'us') {
    return refuse(`${PROFILE_PREFIX_FLAG} must be unset or "us"; other profiles leave US regions`);
  }
  const requested = model.trim();
  if (US_PROFILE_ID.test(requested)) {
    return { ok: true, effective: requested, profileId: requested };
  }
  const shown = requested.slice(0, 80);
  if (NON_US_PROFILE_ID.test(requested)) {
    return refuse(`model "${shown}" is not a US inference profile`);
  }
  const name = requested.toLowerCase();
  if (!Object.hasOwn(BEDROCK_PROFILES, name)) {
    return refuse(`model "${shown}" has no Bedrock US profile (bedrock/modelIds.ts)`);
  }
  const fallback = Object.hasOwn(BEDROCK_FALLBACKS, name) ? BEDROCK_FALLBACKS[name] : null;
  const effective = fallback && !operatorVerified(name, env) ? fallback : name;
  return { ok: true, effective, profileId: BEDROCK_PROFILES[effective] };
}

/**
 * The model that runs when `model` is requested: its recorded fallback, or
 * itself. A refused id comes back unchanged, because nothing runs for it (the
 * transport refuses it before any request). For callers that record which model
 * produced a result, such as the vision readers.
 */
export function bedrockEffectiveModel(model: string, env: EnvGetter): string {
  const resolved = resolveBedrockModel(model, env);
  return resolved.ok ? resolved.effective : model.trim();
}
