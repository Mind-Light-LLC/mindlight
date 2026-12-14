import { describe, expect, it } from 'vitest';
import type { EvidenceRecord } from '@api';
import {
  assessCitation,
  canonicalEvidenceValue,
  emptyVerdictCounts,
  hashEvidenceValue,
  isBacked,
  tallyVerdicts,
  type SealedCitationAttrs,
} from './evidenceVerdict';
import { hashCitedText } from '../citations/citationMarks';

const TEXT = 'we served 412 people';

function resolved(value: unknown): EvidenceRecord {
  return {
    status: 'resolved',
    ref: 'outcome:abc',
    kind: 'outcome',
    id: 'abc',
    label: 'People served',
    value,
    unit: 'people',
    labelSuppressed: false,
  };
}

function sealed(over: Partial<SealedCitationAttrs> = {}): SealedCitationAttrs {
  return { ref: 'outcome:abc', h: hashCitedText(TEXT), v: hashEvidenceValue(412), ...over };
}

describe('canonicalEvidenceValue', () => {
  it('collapses numeric string and number to one form', () => {
    // PostgREST returns numerics as a number or a string depending on precision.
    // 412 must not read as different from "412.00".
    expect(canonicalEvidenceValue(412)).toBe(canonicalEvidenceValue('412'));
    expect(canonicalEvidenceValue('412.00')).toBe(canonicalEvidenceValue(412));
  });

  it('keeps non-numeric text as trimmed text', () => {
    expect(canonicalEvidenceValue('  Meals served ')).toBe('Meals served');
  });

  it('treats null, undefined and blank as the same empty value', () => {
    expect(canonicalEvidenceValue(null)).toBe('');
    expect(canonicalEvidenceValue(undefined)).toBe('');
    expect(canonicalEvidenceValue('   ')).toBe('');
  });

  it('does not confuse 0 with absent', () => {
    // A real outcome of zero is a fact, not a missing value.
    expect(canonicalEvidenceValue(0)).toBe('0');
    expect(canonicalEvidenceValue(0)).not.toBe(canonicalEvidenceValue(null));
  });
});

describe('assessCitation', () => {
  it('traceable when text and evidence both still match', () => {
    const result = assessCitation(sealed(), TEXT, resolved(412));
    expect(result.verdict).toBe('traceable');
    expect(result).toMatchObject({ textIntact: true, evidenceIntact: true });
  });

  it('edited when the covered text changed', () => {
    const result = assessCitation(sealed(), 'we served 500 people', resolved(412));
    expect(result.verdict).toBe('edited');
    // Not claimed either way: comparing a value against text nobody kept is
    // meaningless, so it stays unknown rather than defaulting.
    expect(result.evidenceIntact).toBeNull();
  });

  it('evidence-changed when the text held but the row moved', () => {
    // THE HOLE THIS MODULE CLOSES. Text hash still matches; the workspace
    // corrected the outcome underneath it.
    const result = assessCitation(sealed(), TEXT, resolved(407));
    expect(result.verdict).toBe('evidence-changed');
    expect(result).toMatchObject({ textIntact: true, evidenceIntact: false });
  });

  it('unresolved when the ref points at nothing in this workspace', () => {
    const missing: EvidenceRecord = {
      status: 'unresolved',
      ref: 'outcome:abc',
      reason: 'not-found',
    };
    expect(assessCitation(sealed(), TEXT, missing).verdict).toBe('unresolved');
    expect(assessCitation(sealed(), TEXT, null).verdict).toBe('unresolved');
  });

  it('unresolved OUTRANKS edited', () => {
    // A citation pointing at nothing cannot be "edited"; it is simply not
    // evidence, and that is the more useful thing to tell a reader.
    const missing: EvidenceRecord = {
      status: 'unresolved',
      ref: 'outcome:abc',
      reason: 'not-found',
    };
    expect(assessCitation(sealed(), 'totally different', missing).verdict).toBe('unresolved');
  });

  it('unsealed, never traceable, when the citation carries no value hash', () => {
    // Citations attached before `v` existed. Reporting these as traceable would
    // be the false green the whole feature exists to avoid.
    const result = assessCitation(sealed({ v: null }), TEXT, resolved(412));
    expect(result.verdict).toBe('unsealed');
    expect(result.evidenceIntact).toBeNull();
    expect(isBacked(result.verdict)).toBe(false);
  });

  it('reports text integrity even on an unresolved ref', () => {
    const missing: EvidenceRecord = {
      status: 'unresolved',
      ref: 'outcome:abc',
      reason: 'malformed',
    };
    expect(assessCitation(sealed(), TEXT, missing).textIntact).toBe(true);
  });

  it('survives a zero-valued evidence row', () => {
    const zero = sealed({ v: hashEvidenceValue(0) });
    expect(assessCitation(zero, TEXT, resolved(0)).verdict).toBe('traceable');
    expect(assessCitation(zero, TEXT, resolved(null)).verdict).toBe('evidence-changed');
  });
});

describe('isBacked', () => {
  it('accepts only traceable', () => {
    expect(isBacked('traceable')).toBe(true);
    for (const verdict of ['edited', 'evidence-changed', 'unresolved', 'unsealed'] as const) {
      expect(isBacked(verdict)).toBe(false);
    }
  });
});

describe('tallyVerdicts', () => {
  it('counts every verdict and starts from zero', () => {
    expect(emptyVerdictCounts()).toEqual({
      traceable: 0,
      edited: 0,
      'evidence-changed': 0,
      unresolved: 0,
      unsealed: 0,
    });
    const counts = tallyVerdicts([
      assessCitation(sealed(), TEXT, resolved(412)),
      assessCitation(sealed(), TEXT, resolved(407)),
      assessCitation(sealed(), 'edited text', resolved(412)),
    ]);
    expect(counts).toMatchObject({ traceable: 1, 'evidence-changed': 1, edited: 1 });
  });
});
