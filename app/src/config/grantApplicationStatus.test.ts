import { describe, it, expect } from 'vitest';
import { isDraftingStatus, isOpenStatus, toDisplayStatus } from './grantApplicationStatus';

/**
 * The production status census, read off `nonprofit_grant_applications` on
 * 2026-08-26: saved 3, in_progress 5, awarded 2. Pinned as a fixture, not as a
 * live read: the point is the arithmetic two screens do over the same rows, and
 * that has to be checkable offline.
 */
const PRODUCTION_ROWS: Array<{ status: string | null }> = [
  ...Array.from({ length: 3 }, () => ({ status: 'saved' })),
  ...Array.from({ length: 5 }, () => ({ status: 'in_progress' })),
  ...Array.from({ length: 2 }, () => ({ status: 'awarded' })),
];

describe('grant application status vocabulary', () => {
  it('counts an application being written as open', () => {
    // The bug: Home tested `status === 'saved'`, so five in-progress
    // applications were open in the Grants tab and invisible on Home.
    expect(isOpenStatus('in_progress')).toBe(true);
    expect(isOpenStatus('saved')).toBe(true);
    expect(isOpenStatus('discovered')).toBe(true);
    expect(isOpenStatus('submitted')).toBe(true);
  });

  it('counts a terminal application as closed', () => {
    expect(isOpenStatus('awarded')).toBe(false);
    expect(isOpenStatus('declined')).toBe(false);
    expect(isOpenStatus('dismissed')).toBe(false);
  });

  it('gives Home and the Grants tab the same open count over production rows', () => {
    const open = PRODUCTION_ROWS.filter((row) => isOpenStatus(row.status)).length;
    // 3 saved + 5 in_progress. The two awarded are terminal.
    expect(open).toBe(8);
  });

  it('keeps the drafting caption a subset of the open number above it', () => {
    const open = PRODUCTION_ROWS.filter((row) => isOpenStatus(row.status)).length;
    const drafting = PRODUCTION_ROWS.filter((row) => isDraftingStatus(row.status)).length;
    expect(drafting).toBe(5);
    expect(drafting).toBeLessThanOrEqual(open);
  });

  it('holds drafting inside open for every value in the vocabulary', () => {
    const every = [
      'discovered',
      'saved',
      'researching',
      'in_progress',
      'drafting',
      'draft',
      'extracted',
      'processing',
      'pending',
      'in_review',
      'reviewing',
      'submitted',
      'awarded',
      'declined',
      'rejected',
      'failed',
      'dismissed',
      'nonsense',
      '',
      null,
    ];
    for (const status of every) {
      if (isDraftingStatus(status)) expect(isOpenStatus(status)).toBe(true);
    }
  });

  it('falls back to a neutral, non-terminal chip for an unmapped value', () => {
    expect(toDisplayStatus('something-new').key).toBe('unknown');
    expect(toDisplayStatus(null).terminal).toBe(false);
    expect(isOpenStatus('something-new')).toBe(true);
  });

  it('normalizes case and surrounding space', () => {
    expect(toDisplayStatus('  In_Progress ').key).toBe('drafting');
  });
});
