import { describe, expect, it } from 'vitest';
import { dashboardTabOf, readApprovedWrites, workspaceLabelOf } from './philActionReceiptModel';

const COMMITTED = {
  outcome: 'committed',
  writeAction: 'event-create',
  title: 'Donor Appreciation Brunch',
  recordId: 'evt-1',
  recordLink: '/dashboard?tab=events',
  auditId: 'e7a2c0d1',
  auditRecordId: 'e7a2c0d1-1111-4222-8333-444455556666',
  undoUntil: '2026-12-09T18:02:00.000Z',
};

const receipt = (...approvedWrites: unknown[]) => ({
  v: 2,
  steps: approvedWrites.map((approvedWrite, stepIndex) => ({ stepIndex, approvedWrite })),
});

describe('philActionReceiptModel', () => {
  it('reads committed and refused approved writes in step order', () => {
    const refused = {
      outcome: 'refused',
      writeAction: 'event-create',
      reason: 'already_approved',
      message: 'This change was already approved.',
    };
    expect(readApprovedWrites(receipt(COMMITTED, refused))).toEqual([COMMITTED, refused]);
  });

  it('drops a step missing any receipt field instead of half drawing it', () => {
    expect(readApprovedWrites(receipt({ ...COMMITTED, auditRecordId: '' }))).toEqual([]);
    expect(readApprovedWrites(receipt({ ...COMMITTED, outcome: 'maybe' }))).toEqual([]);
    expect(readApprovedWrites(receipt({ outcome: 'refused', writeAction: 'x' }))).toEqual([]);
  });

  it('reads nothing from a flag-off receipt or a malformed value', () => {
    expect(readApprovedWrites({ v: 2, steps: [{ stepIndex: 0, status: 'blocked' }] })).toEqual([]);
    expect(readApprovedWrites(null)).toEqual([]);
    expect(readApprovedWrites({ steps: 'no' })).toEqual([]);
  });

  it('opens only in-app dashboard tabs', () => {
    expect(dashboardTabOf('/dashboard?tab=events')).toBe('events');
    expect(dashboardTabOf('https://example.com/?tab=events')).toBeNull();
    expect(dashboardTabOf('/dashboard?tab=<script>')).toBeNull();
    expect(workspaceLabelOf('events')).toBe('Events');
    expect(workspaceLabelOf(null)).toBe('record');
  });
});
