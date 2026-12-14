import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { PhilVoiceConsentModal } from './PhilVoiceConsentModal';

/** The voice consent dialog on the Modal contract (D1.1c). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(onDismiss = vi.fn(), onConfirm = vi.fn()) {
  const utils = render(<PhilVoiceConsentModal open onConfirm={onConfirm} onDismiss={onDismiss} />);
  return { ...utils, onDismiss, onConfirm };
}

describe('PhilVoiceConsentModal contract', () => {
  it('renders nothing while closed', () => {
    render(<PhilVoiceConsentModal open={false} onConfirm={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Live voice with Phil' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveFocus();
  });

  it('declines on Escape', () => {
    const { onDismiss, onConfirm } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);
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
            Start voice
          </button>
          <PhilVoiceConsentModal
            open={open}
            onConfirm={() => setOpen(false)}
            onDismiss={() => setOpen(false)}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Start voice' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
