import { describe, it, expect } from 'vitest';
import { readEligibilityTrail } from './eligibilityTrail';

/**
 * The normalizer is the trust seam: it turns a loosely-typed jsonb column into a
 * safe view model. These tests pin the honest-framing behaviours (unknown enums
 * default to 'unknown', bad rows drop, no throw on garbage) so a future edit
 * cannot quietly fabricate or crash.
 */
describe('readEligibilityTrail', () => {
  it('normalizes a well-formed trail with mixed statuses and a citation', () => {
    const trail = readEligibilityTrail({
      version: 1,
      verdict: 'likely_eligible',
      analyzed_at: '2026-07-02T00:00:00.000Z',
      source: { parser: 'nofo-parser', parser_version: '1', ref: 'guideline_text' },
      criteria: [
        {
          label: '501(c)(3) status required',
          status: 'pass',
          reason: 'Applicant is a registered 501(c)(3).',
          citation: {
            kind: 'nofo',
            ref_id: 'p3-eligibility',
            snippet: 'Eligible applicants are...',
          },
        },
        {
          label: 'Must operate in California',
          status: 'blocker',
          reason: 'Org is based in Nevada.',
          citation: null,
        },
      ],
    });

    expect(trail).not.toBeNull();
    expect(trail?.verdict).toBe('likely_eligible');
    expect(trail?.analyzedAt).toBe('2026-07-02T00:00:00.000Z');
    expect(trail?.source).toEqual({
      parser: 'nofo-parser',
      parserVersion: '1',
      ref: 'guideline_text',
    });
    expect(trail?.criteria).toHaveLength(2);
    expect(trail?.criteria[0].status).toBe('pass');
    expect(trail?.criteria[0].citation).toEqual({
      kind: 'nofo',
      refId: 'p3-eligibility',
      snippet: 'Eligible applicants are...',
    });
    expect(trail?.criteria[1].status).toBe('blocker');
    expect(trail?.criteria[1].citation).toBeNull();
  });

  it('returns null for null and non-object input', () => {
    expect(readEligibilityTrail(null)).toBeNull();
    expect(readEligibilityTrail(undefined)).toBeNull();
    expect(readEligibilityTrail('string')).toBeNull();
    expect(readEligibilityTrail(42)).toBeNull();
    expect(readEligibilityTrail([])).toBeNull();
  });

  it('coerces an unknown criterion status to unknown', () => {
    const trail = readEligibilityTrail({
      verdict: 'eligible',
      criteria: [{ label: 'Something', status: 'maybe', reason: 'r' }],
    });
    expect(trail?.criteria[0].status).toBe('unknown');
  });

  it('coerces an unknown verdict to unknown', () => {
    const trail = readEligibilityTrail({ verdict: 'super_eligible', criteria: [] });
    expect(trail?.verdict).toBe('unknown');
  });

  it('drops a malformed criterion entry instead of throwing', () => {
    const trail = readEligibilityTrail({
      verdict: 'unknown',
      criteria: [
        null,
        'not an object',
        { status: 'pass' }, // no label -> dropped
        { label: '   ' }, // blank label -> dropped
        { label: 'Kept', status: 'pass', reason: 'ok' },
      ],
    });
    expect(trail?.criteria).toHaveLength(1);
    expect(trail?.criteria[0].label).toBe('Kept');
  });

  it('preserves a criterion with a null citation', () => {
    const trail = readEligibilityTrail({
      verdict: 'unknown',
      criteria: [{ label: 'No source', status: 'unknown', reason: 'Unclear', citation: null }],
    });
    expect(trail?.criteria).toHaveLength(1);
    expect(trail?.criteria[0].citation).toBeNull();
  });

  it('drops an empty citation (all blank fields) to null', () => {
    const trail = readEligibilityTrail({
      verdict: 'unknown',
      criteria: [
        {
          label: 'Blank cite',
          status: 'pass',
          reason: 'r',
          citation: { kind: 'nofo', ref_id: '', snippet: '' },
        },
      ],
    });
    expect(trail?.criteria[0].citation).toBeNull();
  });

  it('preserves an empty criteria array and defaults version to 1', () => {
    const trail = readEligibilityTrail({ verdict: 'ineligible', criteria: [] });
    expect(trail?.criteria).toEqual([]);
    expect(trail?.version).toBe(1);
    expect(trail?.verdict).toBe('ineligible');
  });

  it('never throws on deeply malformed garbage', () => {
    expect(() =>
      readEligibilityTrail({
        version: 'x',
        verdict: 42,
        source: 'nope',
        analyzed_at: 99,
        criteria: 'not-an-array',
      }),
    ).not.toThrow();
    const trail = readEligibilityTrail({
      version: 'x',
      verdict: 42,
      source: 'nope',
      analyzed_at: 99,
      criteria: 'not-an-array',
    });
    expect(trail?.version).toBe(1);
    expect(trail?.verdict).toBe('unknown');
    expect(trail?.source).toBeNull();
    expect(trail?.analyzedAt).toBeNull();
    expect(trail?.criteria).toEqual([]);
  });
});
