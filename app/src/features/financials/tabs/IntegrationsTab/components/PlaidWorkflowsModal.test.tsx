import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { PlaidWorkflowsModal } from './PlaidWorkflowsModal';

vi.mock('../../../components/PlaidWorkflowsSetup', () => ({
  default: () => (
    <div>
      <button type="button">Enable workflow</button>
    </div>
  ),
}));

/** The Plaid workflows sheet on the Modal contract (D1.1b). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(overrides: Partial<React.ComponentProps<typeof PlaidWorkflowsModal>> = {}) {
  const onClose = vi.fn();
  const utils = render(
    <PlaidWorkflowsModal open onClose={onClose} nonprofitId="np-1" plaidConnected {...overrides} />,
  );
  return { ...utils, onClose };
}

describe('PlaidWorkflowsModal contract', () => {
  it('renders nothing while closed', () => {
    renderModal({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Plaid Core Workflows' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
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
            Open Plaid
          </button>
          <PlaidWorkflowsModal
            open={open}
            onClose={() => setOpen(false)}
            nonprofitId="np-1"
            plaidConnected={false}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Open Plaid' });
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
