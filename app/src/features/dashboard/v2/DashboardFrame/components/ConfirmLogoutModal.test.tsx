import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ConfirmLogoutModal from './ConfirmLogoutModal';
import { zIndex } from '@styles/tokens';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

/** The logout confirm on the Modal contract (D1.1a). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(overrides: Partial<React.ComponentProps<typeof ConfirmLogoutModal>> = {}) {
  const onClose = vi.fn();
  const onConfirm = vi.fn();
  const utils = render(
    <ConfirmLogoutModal
      isOpen
      onClose={onClose}
      onConfirm={onConfirm}
      unsavedItems={[]}
      {...overrides}
    />,
  );
  return { ...utils, onClose, onConfirm };
}

describe('ConfirmLogoutModal contract', () => {
  it('renders nothing while closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'logout.confirmTitle' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('names the unsaved-work variant by its own heading', () => {
    renderModal({ unsavedItems: ['Grant draft'] });
    expect(screen.getByRole('dialog', { name: 'logout.unsavedTitle' })).toHaveTextContent(
      'Grant draft',
    );
  });

  it('closes on Escape without confirming', () => {
    const { onClose, onConfirm } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const buttons = screen.getAllByRole('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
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
            Log out
          </button>
          <ConfirmLogoutModal
            isOpen={open}
            onClose={() => setOpen(false)}
            onConfirm={vi.fn()}
            unsavedItems={[]}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Log out' });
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
