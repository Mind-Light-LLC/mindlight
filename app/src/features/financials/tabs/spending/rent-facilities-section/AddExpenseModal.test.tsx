import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { AddExpenseModal } from './AddExpenseModal';

vi.mock('@components/ui/CustomSelect', () => ({
  default: ({ children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
    <select {...rest}>{children}</select>
  ),
}));

/** The recurring-expense form on the Modal contract (D1.1b). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(overrides: Partial<React.ComponentProps<typeof AddExpenseModal>> = {}) {
  const onClose = vi.fn();
  const onAdd = vi.fn();
  const utils = render(<AddExpenseModal isOpen onClose={onClose} onAdd={onAdd} {...overrides} />);
  return { ...utils, onClose, onAdd };
}

describe('AddExpenseModal contract', () => {
  it('renders nothing while closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Add Recurring Expense' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape without submitting', () => {
    const { onClose, onAdd } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Add expense
          </button>
          <AddExpenseModal isOpen={open} onClose={() => setOpen(false)} onAdd={vi.fn()} />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Add expense' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toHaveFocus();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(opener).toHaveFocus();
  });
});
