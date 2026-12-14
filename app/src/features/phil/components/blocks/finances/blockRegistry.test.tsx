import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FinancesBlockRenderer, financesBlockRegistry } from './blockRegistry';
import {
  FINANCES_APPROVAL_KINDS,
  FINANCES_BLOCK_KINDS,
  type FinancesBlock,
  type FinancesBlockKind,
} from './financesBlockTypes';

const fund = { id: 'f-1', name: 'Youth Arts Fund', restriction: 'temporarily_restricted' as const };
const clause = { source: 'IRC 170(f)(8)', clause: 'A written acknowledgment is required.' };

const fixtures: Record<FinancesBlockKind, FinancesBlock> = {
  'finances.gift_match': {
    kind: 'finances.gift_match',
    id: 'gm-1',
    currency: 'USD',
    gift: { id: 'g-1', donorName: 'Ana Ruiz', amountMinor: 50_000, receivedOn: '2026-10-01' },
    deposit: { id: 'd-1', account: 'Checking', amountMinor: 50_000, depositedOn: '2026-10-02' },
    fund,
    confidence: 0.9,
    reason: 'Same amount.',
  },
  'finances.restriction_release': {
    kind: 'finances.restriction_release',
    id: 'rr-1',
    currency: 'USD',
    fund,
    restrictedMinor: 1_000,
    releaseMinor: 500,
    purpose: 'Stipends.',
    term: { source: 'Grant agreement', clause: 'Stipends allowed.' },
    requiresApproval: true,
    approvalRevision: 2,
  },
  'finances.journal_preview': {
    kind: 'finances.journal_preview',
    id: 'jp-1',
    currency: 'USD',
    target: 'quickbooks',
    entryDate: '2026-10-05',
    memo: 'Release',
    lines: [
      { accountName: 'A', debitMinor: 500, creditMinor: 0 },
      { accountName: 'B', debitMinor: 0, creditMinor: 500 },
    ],
    balances: [{ accountName: 'A', beforeMinor: 1_000, afterMinor: 500 }],
    requiresApproval: true,
    approvalRevision: 2,
  },
  'finances.acknowledgment_batch': {
    kind: 'finances.acknowledgment_batch',
    id: 'ab-1',
    currency: 'USD',
    letters: [
      {
        giftId: 'g-1',
        donorName: 'Ana Ruiz',
        amountMinor: 50_000,
        receivedOn: '2026-10-01',
        jurisdictionClause: clause,
      },
    ],
    requiresApproval: true,
    approvalRevision: 2,
  },
};

describe('financesBlockRegistry', () => {
  it('maps every kind to a renderer', () => {
    expect(Object.keys(financesBlockRegistry).sort()).toEqual([...FINANCES_BLOCK_KINDS].sort());
  });

  it.each(FINANCES_APPROVAL_KINDS)(
    '%s always renders an Approve control that fires only on click',
    (kind) => {
      const onApprove = vi.fn();
      const { unmount } = render(
        <FinancesBlockRenderer block={fixtures[kind]} onApprove={onApprove} />,
      );
      expect(onApprove).not.toHaveBeenCalled();
      const approve = screen.getByTestId('finances-approval-approve');
      expect(approve.textContent).toMatch(/^Approve/);
      fireEvent.click(approve);
      expect(onApprove).toHaveBeenCalledWith(fixtures[kind]);
      unmount();
    },
  );

  it('routes the gift match Confirm to its own handler, not onApprove', () => {
    const onApprove = vi.fn();
    const onConfirmMatch = vi.fn();
    render(
      <FinancesBlockRenderer
        block={fixtures['finances.gift_match']}
        onApprove={onApprove}
        onConfirmMatch={onConfirmMatch}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirmMatch).toHaveBeenCalledTimes(1);
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('renders nothing for a kind it does not know', () => {
    const unknown = { kind: 'finances.payroll_run' } as unknown as FinancesBlock;
    const { container } = render(<FinancesBlockRenderer block={unknown} />);
    expect(container.innerHTML).toBe('');
  });
});
