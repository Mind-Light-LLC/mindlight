import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { QuietPhaseInfoModal } from './QuietPhaseInfoModal';

/** The quiet-phase explainer on the Modal contract (D1.1b). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

describe('QuietPhaseInfoModal contract', () => {
  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = render(<QuietPhaseInfoModal onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'The Quiet Phase Strategy' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<QuietPhaseInfoModal onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    render(<QuietPhaseInfoModal onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    const items = focusableWithin(dialog);
    expect(items).toHaveLength(1);
    const only = items[0];
    only.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(only).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(only).toHaveFocus();
    // Focus that has left the dialog is pulled back to its first control.
    document.body.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(only).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            What is the quiet phase
          </button>
          {open ? <QuietPhaseInfoModal onClose={() => setOpen(false)} /> : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'What is the quiet phase' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toHaveFocus();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
