import { describe, it, expect } from 'vitest';
import { readExtractedRequirement, readExtractedRequirements } from './grantRequirements.types';

/**
 * The extracted-requirement normalizer never throws, coerces a citation to null
 * when nothing is citable, drops rows with an unknown kind (rather than misfiling
 * them) or a blank label, and tolerates a numeric-string confidence and a malformed
 * citation jsonb. These tests cover each branch.
 */

describe('readExtractedRequirement', () => {
  it('normalizes a full row', () => {
    const row = readExtractedRequirement({
      id: 'r1',
      application_id: 'app1',
      kind: 'deadline',
      label: 'Application deadline',
      value: '2026-08-01',
      citation: { doc_id: 'nofo', page: 'p3', snippet: 'Due by August 1.' },
      confidence: 0.9,
      source: 'nofo-parser',
      model_version: 'v2',
      order_index: 2,
      created_at: '2026-07-01T00:00:00Z',
    });
    expect(row).toEqual({
      id: 'r1',
      applicationId: 'app1',
      kind: 'deadline',
      label: 'Application deadline',
      value: '2026-08-01',
      citation: { docId: 'nofo', page: 'p3', snippet: 'Due by August 1.' },
      confidence: 0.9,
      source: 'nofo-parser',
      modelVersion: 'v2',
      orderIndex: 2,
      createdAt: '2026-07-01T00:00:00Z',
    });
  });

  it('returns null for null / non-object input', () => {
    expect(readExtractedRequirement(null)).toBeNull();
    expect(readExtractedRequirement('nope')).toBeNull();
    expect(readExtractedRequirement(42)).toBeNull();
    expect(readExtractedRequirement([{ kind: 'deadline', label: 'x' }])).toBeNull();
  });

  it('drops a row with an unknown kind rather than misfiling it', () => {
    expect(readExtractedRequirement({ kind: 'mystery', label: 'x' })).toBeNull();
    expect(readExtractedRequirement({ kind: 42, label: 'x' })).toBeNull();
  });

  it('drops a row with a blank label', () => {
    expect(readExtractedRequirement({ kind: 'funding', label: '   ' })).toBeNull();
    expect(readExtractedRequirement({ kind: 'funding' })).toBeNull();
  });

  it('coerces a citation with all-blank fields to null', () => {
    const row = readExtractedRequirement({
      kind: 'eligibility',
      label: 'Must be a 501c3',
      citation: { doc_id: '', page: '  ', snippet: '' },
    });
    expect(row?.citation).toBeNull();
  });

  it('tolerates a malformed citation jsonb by coercing missing keys', () => {
    const row = readExtractedRequirement({
      kind: 'eligibility',
      label: 'Location',
      citation: { snippet: 'Applicants must operate in-state.' },
    });
    expect(row?.citation).toEqual({
      docId: '',
      page: '',
      snippet: 'Applicants must operate in-state.',
    });
  });

  it('coerces a numeric-string confidence and nulls a non-finite one', () => {
    expect(
      readExtractedRequirement({ kind: 'section', label: 'Narrative', confidence: '0.5' })
        ?.confidence,
    ).toBe(0.5);
    expect(
      readExtractedRequirement({ kind: 'section', label: 'Narrative', confidence: 'nope' })
        ?.confidence,
    ).toBeNull();
    expect(
      readExtractedRequirement({ kind: 'section', label: 'Narrative' })?.confidence,
    ).toBeNull();
  });

  it('nulls a blank value and defaults order_index and source', () => {
    const row = readExtractedRequirement({ kind: 'attachment', label: 'IRS letter', value: '  ' });
    expect(row?.value).toBeNull();
    expect(row?.orderIndex).toBe(0);
    expect(row?.source).toBe('nofo-parser');
  });
});

describe('readExtractedRequirements', () => {
  it('returns [] for non-array input', () => {
    expect(readExtractedRequirements(null)).toEqual([]);
    expect(readExtractedRequirements({ kind: 'deadline' })).toEqual([]);
  });

  it('drops the entries the single-row reader rejects', () => {
    const rows = readExtractedRequirements([
      { kind: 'deadline', label: 'Deadline A' },
      { kind: 'mystery', label: 'dropped' },
      { kind: 'section', label: '   ' },
      { kind: 'funding', label: 'Max award', value: '50000' },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.label)).toEqual(['Deadline A', 'Max award']);
  });
});
