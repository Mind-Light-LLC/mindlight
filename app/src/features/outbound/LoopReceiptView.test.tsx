import { describe, expect, it, vi } from 'vitest';

import { receiptVerdict } from './LoopReceiptView';
import type { CoordinationReceipt } from '@api';

vi.mock('@api', () => ({ coordinationLoopsApi: { receipt: vi.fn() } }));

function receipt(
  over: Partial<CoordinationReceipt['loop']>,
  completeness: Partial<CoordinationReceipt['completeness']> = {},
): CoordinationReceipt {
  return {
    receipt_version: 1,
    generated_at: '2026-09-14T19:00:00Z',
    loop: {
      id: 'l',
      kind: 'volunteer_enquiry',
      status: 'open',
      outcome: null,
      bypassed: false,
      platform_staff_acted: false,
      opened_at: '',
      opened_clock: 1,
      completed_at: null,
      completed_clock: null,
      ...over,
    },
    organization: null,
    principal: { proposer: null, decided_by: null, approved_by: null },
    evidence: [],
    action: null,
    outcome: null,
    completeness: {
      steps_present: [],
      steps_missing: [],
      complete: false,
      counts_toward_gate: false,
      ...completeness,
    },
  };
}

describe('receiptVerdict: the ledger flags, never softened', () => {
  it('a complete clean loop counts', () => {
    expect(
      receiptVerdict(
        receipt(
          { status: 'completed', outcome: 'confirmed' },
          { complete: true, counts_toward_gate: true },
        ),
      ),
    ).toContain('Counts toward');
  });
  it('a bypassed loop says so even when complete', () => {
    expect(
      receiptVerdict(
        receipt({ status: 'completed', outcome: 'confirmed', bypassed: true }, { complete: true }),
      ),
    ).toContain('Bypassed');
  });
  it('a Mind Light hand is named', () => {
    expect(
      receiptVerdict(
        receipt(
          { status: 'completed', outcome: 'confirmed', platform_staff_acted: true },
          { complete: true },
        ),
      ),
    ).toContain('Mind Light address');
  });
  it('declined, failed and waiting each read plainly', () => {
    expect(receiptVerdict(receipt({ status: 'declined', outcome: 'declined' }))).toContain(
      'Declined',
    );
    expect(receiptVerdict(receipt({ outcome: 'failed' }))).toContain('send failed');
    expect(receiptVerdict(receipt({}, { steps_missing: ['gated'] }))).toContain(
      'Waiting on: gated',
    );
  });
});
