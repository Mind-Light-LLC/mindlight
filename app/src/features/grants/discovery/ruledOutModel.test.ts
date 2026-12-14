import { describe, it, expect } from 'vitest';
import {
  EXCLUSION_LABELS,
  readExclusionReason,
  readRuledOutRow,
  readRuledOutRows,
  withoutDismissed,
  type RuledOutRow,
} from './ruledOutModel';

const row = (over: Partial<Record<string, unknown>> = {}) => ({
  opportunity_url: 'https://weingartfnd.org/arts',
  title: 'Neighborhood Arts Partnership Fund',
  funder_name: 'Weingart Foundation',
  reason: 'invitation-only',
  sentence: 'Weingart Foundation accepts no unsolicited applications.',
  citation_url: 'https://weingartfnd.org/arts',
  ...over,
});

describe('ruledOutModel', () => {
  it('reads a well-formed row', () => {
    const parsed = readRuledOutRow(row());
    expect(parsed?.reason).toBe('invitation-only');
    expect(parsed?.funderName).toBe('Weingart Foundation');
    expect(parsed?.citationUrl).toBe('https://weingartfnd.org/arts');
  });

  it('accepts camelCase from a client-side producer', () => {
    const parsed = readRuledOutRow({
      opportunityUrl: 'https://x.org/a',
      title: 'A',
      funderName: 'F',
      reason: 'geography-mismatch',
      sentence: 'Outside the funded states.',
      citationUrl: 'https://x.org/a',
    });
    expect(parsed?.opportunityUrl).toBe('https://x.org/a');
    expect(parsed?.reason).toBe('geography-mismatch');
  });

  it('KEEPS a row whose reason drifted, degrading only the chip', () => {
    // Dropping it would discard the disqualifier sentence, which is the part
    // that actually saves the reader a month.
    const parsed = readRuledOutRow(row({ reason: 'newly-invented-reason' }));
    expect(parsed).not.toBeNull();
    expect(parsed?.reason).toBe('unknown-reason');
    expect(parsed?.sentence).toBe('Weingart Foundation accepts no unsolicited applications.');
  });

  it('drops a row with no URL, because it could never be corrected', () => {
    expect(readRuledOutRow(row({ opportunity_url: '   ' }))).toBeNull();
    expect(readRuledOutRow(row({ opportunity_url: undefined }))).toBeNull();
  });

  it('drops a row with no title', () => {
    expect(readRuledOutRow(row({ title: '' }))).toBeNull();
  });

  it('never synthesizes a missing sentence', () => {
    const parsed = readRuledOutRow(row({ sentence: undefined }));
    expect(parsed?.sentence).toBe('');
  });

  it('nulls a blank citation rather than storing an empty string', () => {
    expect(readRuledOutRow(row({ citation_url: '' }))?.citationUrl).toBeNull();
  });

  it('never throws on junk', () => {
    expect(readRuledOutRow(null)).toBeNull();
    expect(readRuledOutRow('nope')).toBeNull();
    expect(readRuledOutRow([])).toBeNull();
    expect(readRuledOutRows(null)).toEqual([]);
    expect(readRuledOutRows('nope')).toEqual([]);
  });

  it('drops only the bad entries from a list', () => {
    const rows = readRuledOutRows([
      row(),
      null,
      row({ title: '' }),
      row({ opportunity_url: 'https://b.org' }),
    ]);
    expect(rows).toHaveLength(2);
  });

  it('coerces an unknown reason and labels every known one', () => {
    expect(readExclusionReason('focus-mismatch')).toBe('focus-mismatch');
    expect(readExclusionReason(undefined)).toBe('unknown-reason');
    for (const [reason, label] of Object.entries(EXCLUSION_LABELS)) {
      expect(label.length).toBeGreaterThan(0);
      expect(readExclusionReason(reason)).toBe(reason);
    }
  });

  it('suppresses rows this org already dismissed', () => {
    const rows: RuledOutRow[] = readRuledOutRows([
      row(),
      row({ opportunity_url: 'https://b.org', title: 'B' }),
    ]);
    const kept = withoutDismissed(rows, new Set(['https://weingartfnd.org/arts']));
    expect(kept.map((r) => r.opportunityUrl)).toEqual(['https://b.org']);
  });

  it('returns a copy when nothing is dismissed', () => {
    const rows = readRuledOutRows([row()]);
    const kept = withoutDismissed(rows, new Set());
    expect(kept).toEqual(rows);
    expect(kept).not.toBe(rows);
  });
});
