import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DrawdownPacketModal } from './DrawdownPacketModal';

describe('DrawdownPacketModal', () => {
  it('renders receipt-backed drawdown summary and truncated hashes without resident income or bank details', () => {
    const onClose = vi.fn();
    render(
      <DrawdownPacketModal
        isOpen={true}
        onClose={onClose}
        amountDollars={12500}
        dueLabel="Jun 30, 2027"
        receiptBackedCount={5}
        excludedUnbackedCount={1}
        receiptHashes={[
          'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
          'h-2',
          'h-3',
          'h-4',
          'h-5',
          'h-6',
          'h-7',
        ]}
        funds={[
          {
            fundId: 'fund-1',
            fundName: 'CalWORKs Housing Support',
            spentDollars: 12500,
            awardDollars: 50000,
            spentPercent: 25,
            proofBackedPercent: 100,
          },
        ]}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Funder drawdown packet')).toBeInTheDocument();
    expect(screen.getByText('$12,500')).toBeInTheDocument();
    expect(screen.getByText(/5 receipt-backed payments/)).toBeInTheDocument();
    expect(screen.getByText(/1 unbacked payment excluded/)).toBeInTheDocument();
    expect(screen.getByText('CalWORKs Housing Support')).toBeInTheDocument();
    expect(screen.getByText('abcdef012345...456789')).toBeInTheDocument();
    expect(
      screen.getByText('and 1 more approved receipt hashes in the Auditing inspector bundle'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close packet' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
