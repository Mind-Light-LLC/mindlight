import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilCardRenderer } from './PhilCardRenderer';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';

/**
 * Approved Phil cards keep the edits a person makes. The card's inputs are
 * controlled, Approve sends the values on screen with the change recorded, and
 * an invalid edit is refused before anything is sent.
 */

const STAGED: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Record the vendor bill',
  actionKind: 'assistant_action',
  target: 'sid-expense-intake',
  args: { vendor: 'Acme Suply', amount: 1250, tags: ['ops', 'q4'], due_date: '2026-12-01' },
  risk: 'commits_on_approve',
};
const OPEN: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 1,
  intent: 'Open Finances',
  actionKind: 'navigate',
  target: 'financials',
  args: { label: 'Open Finances' },
  risk: 'read_only',
};

function billCard(): PhilCard {
  return {
    id: 'bill-1',
    kind: 'form',
    title: 'Record vendor bill',
    fields: [
      { key: 'vendor', label: 'Vendor', type: 'text', value: 'Acme Suply', required: true },
      { key: 'amount', label: 'Amount', type: 'number', value: 1250 },
      { key: 'tags', label: 'Tags', type: 'text', value: 'ops, q4' },
      { key: 'due_date', label: 'Due date', type: 'date', value: '2026-12-01' },
    ],
    actions: [STAGED, OPEN],
  };
}

describe('Phil card edits', () => {
  it('sends an edited amount and vendor to the approve call, with what changed', () => {
    const onApply = vi.fn();
    render(<PhilCardRenderer card={billCard()} onApplyActions={onApply} />);
    fireEvent.change(screen.getByTestId('phil-field-vendor'), {
      target: { value: 'Acme Supply' },
    });
    fireEvent.change(screen.getByTestId('phil-field-amount'), { target: { value: '1520' } });
    fireEvent.click(screen.getByTestId('phil-card-apply'));

    expect(onApply).toHaveBeenCalledTimes(1);
    const [actions] = onApply.mock.calls[0] as [TaskActionV1[]];
    expect(actions).toHaveLength(1);
    expect(actions[0].args).toEqual({
      vendor: 'Acme Supply',
      amount: 1520,
      // Untouched fields keep the staged value exactly, never the display text.
      tags: ['ops', 'q4'],
      due_date: '2026-12-01',
    });
    expect(actions[0].preconditions?.humanEdits).toEqual([
      { key: 'vendor', label: 'Vendor', from: 'Acme Suply', to: 'Acme Supply' },
      { key: 'amount', label: 'Amount', from: 1250, to: 1520 },
    ]);
  });

  it('sends the staged action unchanged when nothing was edited', () => {
    const onApply = vi.fn();
    render(<PhilCardRenderer card={billCard()} onApplyActions={onApply} />);
    fireEvent.click(screen.getByTestId('phil-card-apply'));
    expect(onApply).toHaveBeenCalledWith([STAGED], expect.objectContaining({ id: 'bill-1' }));
  });

  it('refuses an invalid edit, says why, and sends nothing', () => {
    const onApply = vi.fn();
    render(<PhilCardRenderer card={billCard()} onApplyActions={onApply} />);
    fireEvent.change(screen.getByTestId('phil-field-vendor'), { target: { value: '  ' } });
    fireEvent.click(screen.getByTestId('phil-card-apply'));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Vendor is required.');
    expect(screen.getByTestId('phil-field-vendor')).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(screen.getByTestId('phil-field-vendor'), { target: { value: 'Acme' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('phil-card-apply'));
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
