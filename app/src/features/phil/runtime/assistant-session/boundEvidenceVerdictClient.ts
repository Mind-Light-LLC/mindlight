import type { PhilEvidenceVerdict } from '@/types/philEnvelope';

/**
 * Client-edge normalization of `message.evidence.verdict`.
 *
 * The envelope carries the validate phase's verdict as a first-class field, but
 * until now `mapPhilEnvelopeToTacticalShape` read only `evidence.citations`,
 * so the UI could see WHAT was cited and never whether the evidence gate ran,
 * passed, or flagged a monetary divergence. Citations are the exhibits; the
 * verdict is the ruling, and a client that reads only the exhibits cannot tell
 * an ungrounded completed turn from a fully cited one.
 *
 * This mirrors the posture of `boundBlocksClient`: the render edge trusts
 * nothing it is handed. The full `PhilEvidenceVerdict` also carries
 * `valueFidelity.claims[]`, a per-claim numeric detail the answer surface never
 * renders, so this narrows to the fields a client actually reads and clamps the
 * two unbounded vectors (the free-text `reason`, the `divergentClaimKeys` list).
 * Pure; never throws.
 *
 * No `any`.
 */

/** Caps applied at the render edge. Display bounds, not a second validator. */
export const EVIDENCE_VERDICT_CAPS_CLIENT = {
  /** The validator composes `reason` from claim keys, so it grows with the skill. */
  reasonMax: 400,
  maxDivergentClaimKeys: 12,
  divergentClaimKeyMax: 80,
} as const;

/**
 * The value-fidelity roll-up a client reads. `claims[]` is deliberately dropped:
 * per-claim stated / evidence values are a finance-audit detail, and putting raw
 * numbers Phil got wrong next to the answer would restate the divergence without
 * the context needed to act on it.
 */
export interface PhilTurnValueFidelity {
  enforced: boolean;
  resolved: boolean;
  ok: boolean;
  divergentClaimKeys: string[];
}

/** The evidence verdict as the turn surface reads it. */
export interface PhilTurnEvidenceVerdict {
  /** False when the citation gate was a no-op (the skill declared no factual claims). */
  enforced: boolean;
  ok: boolean;
  reason: string | null;
  factualClaimCount: number;
  citedClaimCount: number;
  valueFidelity: PhilTurnValueFidelity;
}

function clamp(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** A count is only meaningful as a finite, non-negative integer; anything else reads 0. */
function boundCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function boundValueFidelity(raw: unknown): PhilTurnValueFidelity {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const keys = Array.isArray(source.divergentClaimKeys) ? source.divergentClaimKeys : [];
  return {
    enforced: source.enforced === true,
    resolved: source.resolved === true,
    // Absent / malformed reads as `ok`, matching the Edge default: the rule is a
    // no-op unless a resolver proved a divergence, so a missing field is not a
    // finding and must never render as one.
    ok: source.ok !== false,
    divergentClaimKeys: keys
      .filter((key): key is string => typeof key === 'string' && key.trim().length > 0)
      .slice(0, EVIDENCE_VERDICT_CAPS_CLIENT.maxDivergentClaimKeys)
      .map((key) => clamp(key.trim(), EVIDENCE_VERDICT_CAPS_CLIENT.divergentClaimKeyMax)),
  };
}

/**
 * Normalize a received verdict for the render edge. Returns `null` when the
 * envelope carried none (every v1 / v2 turn), so the caller can carry absence
 * rather than a fabricated pass. A verdict object missing fields is normalized,
 * not dropped: the honest read of a partial verdict is its defaults.
 */
export function boundEvidenceVerdictClient(
  verdict: PhilEvidenceVerdict | null | undefined,
): PhilTurnEvidenceVerdict | null {
  if (!verdict || typeof verdict !== 'object') return null;
  const source = verdict as unknown as Record<string, unknown>;
  const reason = typeof source.reason === 'string' ? source.reason.trim() : '';

  return {
    enforced: source.enforced === true,
    ok: source.ok !== false,
    reason: reason ? clamp(reason, EVIDENCE_VERDICT_CAPS_CLIENT.reasonMax) : null,
    factualClaimCount: boundCount(source.factualClaimCount),
    citedClaimCount: boundCount(source.citedClaimCount),
    valueFidelity: boundValueFidelity(source.valueFidelity),
  };
}
