import { describe, expect, it } from 'vitest';
import {
  EVIDENCE_VERDICT_CAPS_CLIENT,
  boundEvidenceVerdictClient,
} from './boundEvidenceVerdictClient';
import type { PhilEvidenceVerdict } from '@/types/philEnvelope';

const VERDICT: PhilEvidenceVerdict = {
  enforced: true,
  ok: true,
  reason: null,
  factualClaimCount: 3,
  citedClaimCount: 3,
  valueFidelity: {
    enforced: true,
    resolved: true,
    ok: true,
    claims: [],
    divergentClaimKeys: [],
  },
};

/** A received verdict is untrusted input; these assert what the render edge keeps. */
describe('boundEvidenceVerdictClient', () => {
  it('carries absence as null rather than a fabricated pass', () => {
    expect(boundEvidenceVerdictClient(null)).toBeNull();
    expect(boundEvidenceVerdictClient(undefined)).toBeNull();
  });

  it('keeps the fields the answer surface reads', () => {
    expect(boundEvidenceVerdictClient(VERDICT)).toEqual({
      enforced: true,
      ok: true,
      reason: null,
      factualClaimCount: 3,
      citedClaimCount: 3,
      valueFidelity: { enforced: true, resolved: true, ok: true, divergentClaimKeys: [] },
    });
  });

  it('drops the per-claim monetary detail the surface never renders', () => {
    const bounded = boundEvidenceVerdictClient({
      ...VERDICT,
      valueFidelity: {
        ...VERDICT.valueFidelity,
        claims: [
          {
            claimKey: 'revenue_total',
            statedValue: 100,
            evidenceValue: 90,
            delta: 10,
            normalizedError: 0.11,
            tolerance: 0.01,
            withinTolerance: false,
          },
        ],
      },
    });
    expect(bounded?.valueFidelity).not.toHaveProperty('claims');
  });

  it('clamps the reason and caps the divergent claim keys', () => {
    const bounded = boundEvidenceVerdictClient({
      ...VERDICT,
      ok: false,
      reason: 'x'.repeat(900),
      valueFidelity: {
        ...VERDICT.valueFidelity,
        ok: false,
        divergentClaimKeys: Array.from({ length: 40 }, (_, i) => `claim_${i}`),
      },
    });
    expect(bounded?.reason).toHaveLength(EVIDENCE_VERDICT_CAPS_CLIENT.reasonMax);
    expect(bounded?.valueFidelity.divergentClaimKeys).toHaveLength(
      EVIDENCE_VERDICT_CAPS_CLIENT.maxDivergentClaimKeys,
    );
  });

  it('drops blank claim keys and trims the ones it keeps', () => {
    const bounded = boundEvidenceVerdictClient({
      ...VERDICT,
      valueFidelity: {
        ...VERDICT.valueFidelity,
        divergentClaimKeys: ['  revenue_total  ', '   ', '', 'expense_total'],
      },
    });
    expect(bounded?.valueFidelity.divergentClaimKeys).toEqual(['revenue_total', 'expense_total']);
  });

  /**
   * The direction of each default is the whole point. `enforced` defaults FALSE
   * (a verdict that does not say the gate ran did not prove it ran), while `ok`
   * defaults TRUE (matching the Edge: the rule is a no-op until something is
   * proven divergent). Inverting either would make a malformed payload render a
   * claim the validator never made.
   */
  it('normalizes a partial verdict to its defaults instead of dropping it', () => {
    const bounded = boundEvidenceVerdictClient({} as unknown as PhilEvidenceVerdict);
    expect(bounded).toEqual({
      enforced: false,
      ok: true,
      reason: null,
      factualClaimCount: 0,
      citedClaimCount: 0,
      valueFidelity: { enforced: false, resolved: false, ok: true, divergentClaimKeys: [] },
    });
  });

  it('reads a non-finite or negative count as zero', () => {
    const bounded = boundEvidenceVerdictClient({
      ...VERDICT,
      factualClaimCount: Number.NaN,
      citedClaimCount: -4,
    });
    expect(bounded?.factualClaimCount).toBe(0);
    expect(bounded?.citedClaimCount).toBe(0);
  });

  it('treats an empty reason as no reason', () => {
    expect(boundEvidenceVerdictClient({ ...VERDICT, reason: '   ' })?.reason).toBeNull();
  });
});
