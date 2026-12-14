import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AcknowledgmentBatchBlockView } from './AcknowledgmentBatchBlockView';
import type { AcknowledgmentBatchBlock } from './financesBlockTypes';

const clause = { source: 'IRC 170(f)(8)', clause: 'A written acknowledgment is required.' };

const block: AcknowledgmentBatchBlock = {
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
    {
      giftId: 'g-2',
      donorName: 'Lee Park',
      amountMinor: 30_000,
      receivedOn: '2026-10-03',
      jurisdictionClause: clause,
      quidProQuo: {
        goodsDescription: 'two gala seats',
        fairMarketValueMinor: 12_000,
        deductibleMinor: 18_000,
      },
    },
  ],
  requiresApproval: true,
  approvalRevision: 1,
};

describe('AcknowledgmentBatchBlockView', () => {
  it('lists each letter with its cited clause and the quid pro quo disclosure', () => {
    render(<AcknowledgmentBatchBlockView block={block} />);
    expect(screen.getAllByTestId('finances-ack-letter')).toHaveLength(2);
    expect(screen.getAllByTestId('finances-cited-clause')).toHaveLength(2);
    const qpq = screen.getByTestId('finances-ack-qpq').textContent ?? '';
    expect(qpq).toContain('two gala seats');
    expect(qpq).toContain('$120.00');
    expect(qpq).toContain('$180.00 is deductible');
  });

  it('previews one letter at a time with that letter', () => {
    const onPreviewLetter = vi.fn();
    render(<AcknowledgmentBatchBlockView block={block} onPreviewLetter={onPreviewLetter} />);
    fireEvent.click(screen.getByTestId('finances-ack-preview-g-2'));
    expect(onPreviewLetter).toHaveBeenCalledWith(block.letters[1], block);
  });

  it('always shows Approve to send and approves only on click', () => {
    const onApprove = vi.fn();
    render(<AcknowledgmentBatchBlockView block={block} onApprove={onApprove} />);
    const button = screen.getByRole('button', { name: 'Approve to send 2 letters' });
    expect(onApprove).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(onApprove).toHaveBeenCalledWith(block);
  });
});
