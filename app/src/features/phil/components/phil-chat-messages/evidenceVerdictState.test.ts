import { describe, expect, it } from 'vitest';
import { describeEvidenceVerdict } from './evidenceVerdictState';
import type { PhilTurnEvidenceVerdict } from '../../runtime/assistant-session/boundEvidenceVerdictClient';

function verdict(overrides: Partial<PhilTurnEvidenceVerdict> = {}): PhilTurnEvidenceVerdict {
  return {
    enforced: true,
    ok: true,
    reason: null,
    factualClaimCount: 3,
    citedClaimCount: 3,
    valueFidelity: { enforced: false, resolved: false, ok: true, divergentClaimKeys: [] },
    ...overrides,
  };
}

describe('describeEvidenceVerdict', () => {
  it('says nothing when the envelope carried no verdict', () => {
    expect(describeEvidenceVerdict(null)).toBeNull();
    expect(describeEvidenceVerdict(undefined)).toBeNull();
  });

  /**
   * `enforced: false` is the citation gate being a NO-OP, not a failure. A skill
   * that declared no factual claims never made a claim to ground, so neither
   * badge would be true of it.
   */
  it('says nothing when the citation gate never ran', () => {
    expect(describeEvidenceVerdict(verdict({ enforced: false }))).toBeNull();
  });

  it('says nothing when the gate ran but no factual claim was asserted', () => {
    expect(
      describeEvidenceVerdict(verdict({ factualClaimCount: 0, citedClaimCount: 0 })),
    ).toBeNull();
  });

  it('reports full coverage with its counts', () => {
    const note = describeEvidenceVerdict(verdict());
    expect(note?.grounding).toEqual({
      tone: 'grounded',
      label: 'Grounded',
      detail: '3 of 3 claims cited',
    });
    expect(note?.divergence).toBeNull();
  });

  it('singularizes a one-claim turn', () => {
    const note = describeEvidenceVerdict(verdict({ factualClaimCount: 1, citedClaimCount: 1 }));
    expect(note?.grounding?.detail).toBe('1 of 1 claim cited');
  });

  /**
   * THE distinction this whole task exists to make visible: a completed turn
   * that asserted claims and cited nothing used to be indistinguishable from a
   * fully cited one, because the client read only `evidence.citations`.
   */
  it('reports an uncited factual emit, preferring the validator reason', () => {
    const note = describeEvidenceVerdict(
      verdict({
        ok: false,
        citedClaimCount: 0,
        reason: 'Uncited factual claim(s): runway_months. Every factual claim must cite a source.',
      }),
    );
    expect(note?.grounding?.tone).toBe('ungrounded');
    expect(note?.grounding?.label).toBe('Not fully grounded');
    expect(note?.grounding?.detail).toContain('runway_months');
  });

  it('falls back to counts when the verdict failed without a reason', () => {
    const note = describeEvidenceVerdict(verdict({ ok: false, citedClaimCount: 0, reason: null }));
    expect(note?.grounding?.detail).toBe('0 of 3 claims cited');
  });

  /** Partial coverage is not full coverage, even when the validator said ok. */
  it('treats partial coverage as ungrounded', () => {
    const note = describeEvidenceVerdict(verdict({ ok: true, citedClaimCount: 2 }));
    expect(note?.grounding?.tone).toBe('ungrounded');
    expect(note?.grounding?.detail).toBe('2 of 3 claims cited');
  });

  it('names the figures that diverged from their cited record', () => {
    const note = describeEvidenceVerdict(
      verdict({
        valueFidelity: {
          enforced: true,
          resolved: true,
          ok: true,
          divergentClaimKeys: ['revenue_total', 'expense_total'],
        },
      }),
    );
    expect(note?.divergence).toBe(
      '2 figures do not match the cited record: revenue_total, expense_total',
    );
  });

  it('singularizes a single divergent figure', () => {
    const note = describeEvidenceVerdict(
      verdict({
        valueFidelity: {
          enforced: true,
          resolved: true,
          ok: true,
          divergentClaimKeys: ['revenue_total'],
        },
      }),
    );
    expect(note?.divergence).toBe('1 figure does not match the cited record: revenue_total');
  });

  /**
   * A read-only money answer FLAGS an out-of-tolerance figure and stays `ok`,
   * and a skill may emit a money fact while declaring no `factualClaims`. If
   * divergence were gated behind the grounding line, the signal would be hidden
   * on exactly the turns the value-fidelity axis was built for.
   */
  it('surfaces divergence on a turn that has no grounding line at all', () => {
    const note = describeEvidenceVerdict(
      verdict({
        enforced: false,
        factualClaimCount: 0,
        citedClaimCount: 0,
        valueFidelity: {
          enforced: true,
          resolved: true,
          ok: true,
          divergentClaimKeys: ['awarded_amount'],
        },
      }),
    );
    expect(note?.grounding).toBeNull();
    expect(note?.divergence).toContain('awarded_amount');
  });

  /** No monetary claims declared means the rule never ran: silence, not a pass. */
  it('says nothing about value fidelity when the rule was a no-op', () => {
    const note = describeEvidenceVerdict(
      verdict({
        valueFidelity: {
          enforced: false,
          resolved: false,
          ok: true,
          divergentClaimKeys: ['ignored_key'],
        },
      }),
    );
    expect(note?.divergence).toBeNull();
  });
});
