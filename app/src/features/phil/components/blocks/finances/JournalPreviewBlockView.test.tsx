import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { JournalPreviewBlockView } from './JournalPreviewBlockView';
import type { JournalPreviewBlock } from './financesBlockTypes';

const block: JournalPreviewBlock = {
  kind: 'finances.journal_preview',
  id: 'jp-1',
  currency: 'USD',
  target: 'quickbooks',
  entryDate: '2026-10-05',
  memo: 'Release of restriction for fall stipends',
  lines: [
    { accountName: 'Net assets with donor restrictions', debitMinor: 250_000, creditMinor: 0 },
    { accountName: 'Net assets without donor restrictions', debitMinor: 0, creditMinor: 250_000 },
  ],
  balances: [
    {
      accountName: 'Net assets with donor restrictions',
      beforeMinor: 1_000_000,
      afterMinor: 750_000,
    },
    { accountName: 'Net assets without donor restrictions', beforeMinor: null, afterMinor: null },
  ],
  requiresApproval: true,
  approvalRevision: null,
};

describe('JournalPreviewBlockView', () => {
  it('shows every line with debit and credit, and the totals', () => {
    render(<JournalPreviewBlockView block={block} />);
    const lines = screen.getByTestId('finances-journal-lines');
    expect(within(lines).getAllByRole('row')).toHaveLength(4);
    expect(within(lines).getAllByText('$2,500.00')).toHaveLength(4);
  });

  it('shows balances before and after, and unknown as Unknown, never $0', () => {
    render(<JournalPreviewBlockView block={block} />);
    const balances = screen.getByTestId('finances-journal-balances');
    expect(within(balances).getByText('$10,000.00')).toBeTruthy();
    expect(within(balances).getByText('$7,500.00')).toBeTruthy();
    expect(within(balances).getAllByText('Unknown')).toHaveLength(2);
    expect(within(balances).queryByText('$0.00')).toBeNull();
  });

  it('always shows Approve to post and approves only on click', () => {
    const onApprove = vi.fn();
    render(<JournalPreviewBlockView block={block} onApprove={onApprove} />);
    expect(screen.getByText(/Record revision unknown/)).toBeTruthy();
    expect(onApprove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve to post' }));
    expect(onApprove).toHaveBeenCalledWith(block);
  });
});
