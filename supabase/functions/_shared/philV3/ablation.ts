/**
 * Per-layer ablation switches for Phil's runtime (Edge / Deno). An EVAL instrument.
 *
 * Phil's runtime has grown layers that correct or pre-decide for the model: a
 * figure check on cited sentences, a bounce for category-shaped clarify options,
 * a plan round-trip, a prompt directive naming the open record, a tier heuristic,
 * draft hygiene, a validate-and-repair pass, and cite-or-strip itself. Each one
 * was built for a measured incident against the model of its day. Whether it
 * still earns its place is an empirical question, and the only honest way to ask
 * it is to run the same turns with the layer present and absent.
 *
 * This module is the switch. `PHIL_ABLATE` is a comma list of layer ids; a
 * listed layer's own module turns itself into a pass-through that returns what
 * the unguarded path would get if the layer did not exist. `all` ablates every
 * layer. Unset or empty (production) means nothing is ablated and every layer
 * behaves byte-identically to before this file existed.
 *
 * The guards live INSIDE each layer's module, at its exported entry, so no call
 * site changes and deleting a layer later removes its guard with it.
 *
 * Read per call, never cached, so an eval can flip layers between turns in one
 * process. Fail-closed toward production: a runtime without env permission, or
 * an unknown id, ablates nothing. Pure apart from the env read. No `any`.
 * The ablation runner lives at `tests/ablation-eval/`.
 */

/** The env var an eval sets. Never set in production. */
export const PHIL_ABLATE_ENV = 'PHIL_ABLATE' as const;

/** Every layer that carries a switch, by the id the env var names. */
export const ABLATION_LAYER_IDS = [
  'claim_grounding',
  'clarify_grounding',
  'plan_phase',
  'anchor_directive',
  'tier_policy',
  'draft_hygiene',
  'generation_review',
  'cite_or_strip',
] as const;

export type AblationLayerId = (typeof ABLATION_LAYER_IDS)[number];

/** Env reader seam (tests inject a fake). */
export type AblationEnvGetter = (key: string) => string | undefined;

const KNOWN: ReadonlySet<string> = new Set(ABLATION_LAYER_IDS);

function defaultEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    // No env permission (a sandboxed test, a locked-down runtime): nothing is ablated.
    return undefined;
  }
}

/** Parse a raw `PHIL_ABLATE` value into the set of known layer ids it names. */
export function parseAblation(raw: string | undefined): ReadonlySet<AblationLayerId> {
  const out = new Set<AblationLayerId>();
  for (const token of (raw ?? '').split(',')) {
    const id = token.trim().toLowerCase();
    if (id === 'all') return new Set(ABLATION_LAYER_IDS);
    if (KNOWN.has(id)) out.add(id as AblationLayerId);
  }
  return out;
}

/** Whether a layer is switched off for this call. False in production. */
export function isAblated(id: AblationLayerId, env: AblationEnvGetter = defaultEnv): boolean {
  const raw = env(PHIL_ABLATE_ENV) ?? env(LEGACY_ABLATE_ENV);
  if (raw === undefined || raw.trim().length === 0) return false;
  return parseAblation(raw).has(id);
}

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_ABLATE_ENV = PHIL_ABLATE_ENV;
const LEGACY_ABLATE_ENV = 'PHIL_V3_ABLATE' as const;
