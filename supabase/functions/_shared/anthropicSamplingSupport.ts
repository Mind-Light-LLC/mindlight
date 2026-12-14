/**
 * Which Anthropic models still accept the sampling parameters (`temperature`,
 * `top_p`, `top_k`), and the one helper every request builder must go through
 * before putting one on the wire.
 *
 * WHY THIS EXISTS. Anthropic REMOVED sampling parameters starting with Opus 4.7.
 * On Opus 4.7, Opus 4.8, Opus 5, Opus 5.5, Sonnet 5, Sonnet 5.5 and Fable 5 a request carrying
 * `temperature` is rejected with HTTP 400 before the model is ever reached. It is
 * not a warning and not a silently ignored field: the turn fails outright.
 *
 * What that cost here. Four request builders sent `temperature: x ?? 0.35`, so the
 * field was ALWAYS present, never conditional. Phil's tier table maps
 * `strong` to an Opus 4.8-class model, and `PHIL_V3_ASSIST_TIER` defaults to
 * 'auto', which escalates hard turns to `strong`. So every hard assist turn built
 * a request that could not succeed, the provider returned 400, the aware loop
 * degraded to `stop: 'provider_error'`, and the user saw
 * "I could not look that up right now." The `light` (Haiku 4.5) and `balanced`
 * (Sonnet 4.6) tiers still accept sampling params, which is exactly why
 * `build_card` kept completing while `assist` never did: the split was by TIER,
 * not by skill, and that is what made it look like a Phil bug rather than a
 * request-shape bug.
 *
 * FAIL-SAFE BY CONSTRUCTION. Omitting `temperature` is valid on EVERY Anthropic
 * model, past and future; sending it is fatal on the newer ones. The asymmetry is
 * the whole design: this is an ALLOWLIST of the families known to accept it, and
 * anything unrecognized omits. A model released after this file was written is
 * therefore safe by default, and the failure mode of being wrong is a slightly
 * less random completion rather than a dead turn.
 *
 * Do not invert this into a denylist of the models that reject it. That is the
 * shape that produced the outage: it fails open, and it fails open on exactly the
 * newest and most expensive model you just pointed a tier at.
 */

/**
 * Model id prefixes that still accept `temperature` / `top_p` / `top_k`.
 *
 * Matched as prefixes so dated snapshots (`claude-haiku-4-5-20251001`) resolve the
 * same as the bare alias. Ordered oldest-family-first only for readability; the
 * match is order-independent.
 */
const SAMPLING_CAPABLE_PREFIXES: readonly string[] = [
  // Claude 3 family.
  'claude-3-haiku',
  'claude-3-opus',
  'claude-3-sonnet',
  'claude-3-5-sonnet',
  'claude-3-5-haiku',
  'claude-3-7-sonnet',
  // Claude 4.0 / 4.1.
  'claude-opus-4-0',
  'claude-opus-4-1',
  'claude-sonnet-4-0',
  // Claude 4.5.
  'claude-opus-4-5',
  'claude-sonnet-4-5',
  'claude-haiku-4-5',
  // Claude 4.6 — the LAST family that accepts sampling params.
  'claude-opus-4-6',
  'claude-sonnet-4-6',
] as const;

/**
 * True when `modelId` is known to accept sampling parameters.
 *
 * Unknown, empty, or newer ids return false, which means "omit the parameter" —
 * the safe direction. Notably false for `claude-opus-4-7`, `claude-opus-4-8`,
 * `claude-opus-5`, `claude-opus-5-5`, `claude-sonnet-5`, `claude-sonnet-5-5`,
 * `claude-fable-5` and `claude-mythos-5`, every one of which returns HTTP 400
 * when `temperature` is present (re-checked 2026-10-06 for the 5.5 tier bump).
 * Thinking and forced tool_choice have their own allowlist in
 * anthropicModelCompat.ts.
 */
export function supportsSamplingParams(modelId: string | undefined | null): boolean {
  const id = (modelId ?? '').trim().toLowerCase();
  if (id.length === 0) return false;
  return SAMPLING_CAPABLE_PREFIXES.some((prefix) => id.startsWith(prefix));
}

/**
 * The only sanctioned way to put `temperature` on an Anthropic request body.
 *
 * Returns `{ temperature }` when the model accepts it and a value was resolved,
 * and an EMPTY object otherwise, so the caller spreads the result instead of
 * assigning the field:
 *
 * ```ts
 * const body = {
 *   model: modelId,
 *   max_tokens: maxOutputTokens ?? 2048,
 *   ...samplingParamsFor(modelId, temperature ?? 0.35),
 *   messages,
 * };
 * ```
 *
 * Spreading matters: `temperature: undefined` still serializes as a present key
 * under some JSON paths, and a present-but-null `temperature` is still a 400.
 * Returning the key or not returning it at all is the only shape that cannot
 * regress.
 */
export function samplingParamsFor(
  modelId: string | undefined | null,
  temperature: number | undefined,
): Record<string, number> {
  if (temperature === undefined) return {};
  if (!supportsSamplingParams(modelId)) return {};
  return { temperature };
}
