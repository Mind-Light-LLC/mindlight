import { describe, it, expect } from 'vitest';
import {
  readEligibilityDecision,
  readEligibilityDecisions,
} from './grantEligibilityDecisions.types';

/**
 * The normalizer never throws, drops malformed rows, coerces unknown enums to
 * their honest defaults (status -> needs_review, method -> model), coerces a
 * citation to null when nothing is citable, and coerces field_refs to [].
 */

describe('readEligibilityDecision', () => {
  it('normalizes a well-formed row', () => {
    const row = readEligibilityDecision({
      id: 'd1',
      application_id: 'app1',
      criterion_label: '501(c)(3) status required',
      status: 'pass',
      method: 'deterministic',
      reason: 'Registered 501(c)(3).',
      citation: { kind: 'nofo', ref_id: 'p3', snippet: 'Eligible applicants are 501(c)(3).' },
      field_refs: ['irs_subsection'],
      order_index: 2,
      created_at: '2026-07-04T00:00:00.000Z',
    });
    expect(row).not.toBeNull();
    expect(row?.status).toBe('pass');
    expect(row?.method).toBe('deterministic');
    expect(row?.citation?.snippet).toBe('Eligible applicants are 501(c)(3).');
    expect(row?.fieldRefs).toEqual(['irs_subsection']);
    expect(row?.orderIndex).toBe(2);
  });

  it('coerces an unknown status to needs_review', () => {
    const row = readEligibilityDecision({
      criterion_label: 'X',
      status: 'mystery',
      method: 'model',
    });
    expect(row?.status).toBe('needs_review');
  });

  it('coerces an unknown method to model', () => {
    const row = readEligibilityDecision({ criterion_label: 'X', status: 'pass', method: 'wild' });
    expect(row?.method).toBe('model');
  });

  it('drops a row with a blank label', () => {
    expect(readEligibilityDecision({ criterion_label: '   ', status: 'pass' })).toBeNull();
  });

  it('drops a non-object and an array', () => {
    expect(readEligibilityDecision(null)).toBeNull();
    expect(readEligibilityDecision('x')).toBeNull();
    expect(readEligibilityDecision([{ criterion_label: 'X' }])).toBeNull();
  });

  it('coerces a citation to null when ref_id and snippet are both blank', () => {
    const row = readEligibilityDecision({
      criterion_label: 'X',
      status: 'pass',
      citation: { kind: 'nofo', ref_id: '', snippet: '' },
    });
    expect(row?.citation).toBeNull();
  });

  it('coerces field_refs to [] when absent or non-array', () => {
    expect(readEligibilityDecision({ criterion_label: 'X' })?.fieldRefs).toEqual([]);
    expect(
      readEligibilityDecision({ criterion_label: 'X', field_refs: 'nope' })?.fieldRefs,
    ).toEqual([]);
  });
});

describe('readEligibilityDecisions', () => {
  it('returns [] for non-array input and never throws', () => {
    expect(readEligibilityDecisions(null)).toEqual([]);
    expect(readEligibilityDecisions({})).toEqual([]);
  });

  it('drops bad entries and keeps good ones', () => {
    const rows = readEligibilityDecisions([
      { criterion_label: 'Good', status: 'pass', method: 'model' },
      { criterion_label: '' },
      42,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].criterionLabel).toBe('Good');
  });
});
