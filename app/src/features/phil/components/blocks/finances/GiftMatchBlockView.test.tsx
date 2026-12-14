import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GiftMatchBlockView } from './GiftMatchBlockView';
import type { GiftMatchBlock } from './financesBlockTypes';

const block: GiftMatchBlock = {
  kind: 'finances.gift_match',
  id: 'gm-1',
  currency: 'USD',
  gift: { id: 'g-1', donorName: 'Ana Ruiz', amountMinor: 50_000, receivedOn: '2026-10-01' },
  deposit: {
    id: 'd-1',
    account: 'Operating checking',
    amountMinor: 50_000,
    depositedOn: '2026-10-02',
  },
  fund: { id: 'f-1', name: 'Youth Arts Fund', restriction: 'temporarily_restricted' },
  confidence: 0.92,
  reason: 'Same amount, one day apart.',
};

describe('GiftMatchBlockView', () => {
  it('shows gift, deposit and fund side by side with confidence and reason', () => {
    render(<GiftMatchBlockView block={block} />);
    expect(screen.getByTestId('finances-gift-panel').textContent).toContain('$500.00');
    expect(screen.getByTestId('finances-deposit-panel').textContent).toContain(
      'Operating checking',
    );
    expect(screen.getByTestId('finances-fund-panel').textContent).toContain('Youth Arts Fund');
    expect(screen.getByText('92% confident')).toBeTruthy();
    expect(screen.getByText('Same amount, one day apart.')).toBeTruthy();
  });

  it('calls each control back with the block and never on its own', () => {
    const onConfirm = vi.fn();
    const onChangeFund = vi.fn();
    const onSplit = vi.fn();
    render(
      <GiftMatchBlockView
        block={block}
        onConfirm={onConfirm}
        onChangeFund={onChangeFund}
        onSplit={onSplit}
      />,
    );
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change fund' }));
    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    expect(onConfirm).toHaveBeenCalledWith(block);
    expect(onChangeFund).toHaveBeenCalledWith(block);
    expect(onSplit).toHaveBeenCalledWith(block);
  });

  it('is not an approval kind: no approval band', () => {
    render(<GiftMatchBlockView block={block} />);
    expect(screen.queryByRole('group', { name: 'Needs your approval' })).toBeNull();
  });
});
