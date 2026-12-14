import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlertDialogProvider, useAlertDialog } from './AlertDialog';
import { Modal } from './Modal';
import { resetOverlayRuntime } from './modal/overlayRuntime';

/**
 * AlertDialog on the Modal contract (D1.1a). The provider mounts at the app
 * root, so what these prove is that an alert raised from anywhere is labelled,
 * owns Escape, keeps Tab inside itself, and gives focus back to whoever asked.
 */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function Trigger({ onDone }: { onDone: () => void }) {
  const alertDialog = useAlertDialog();
  return (
    <button
      type="button"
      onClick={() => {
        void alertDialog({ title: 'Upload failed', message: 'Try again.' }).then(onDone);
      }}
    >
      Raise alert
    </button>
  );
}

function open(onDone = vi.fn()) {
  render(
    <AlertDialogProvider>
      <Trigger onDone={onDone} />
    </AlertDialogProvider>,
  );
  const trigger = screen.getByRole('button', { name: 'Raise alert' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, onDone };
}

describe('AlertDialog contract', () => {
  it('renders a labelled, modal alertdialog portalled to the body', () => {
    open();
    const dialog = screen.getByRole('alertdialog', { name: 'Upload failed' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('Try again.');
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('lands focus on the acknowledge button', () => {
    open();
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus();
  });

  it('closes on Escape and resolves the caller', async () => {
    const { onDone } = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('still acknowledges on Enter', async () => {
    const { onDone } = open();
    fireEvent.keyDown(window, { key: 'Enter' });
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it('keeps Tab inside the dialog', () => {
    open();
    const ok = screen.getByRole('button', { name: 'OK' });
    expect(ok).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(ok).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(ok).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    const { trigger } = open();
    expect(trigger).not.toHaveFocus();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    });
    expect(trigger).toHaveFocus();
  });

  it('owns Escape when raised from inside a Modal, leaving the Modal open', async () => {
    const onCloseModal = vi.fn();
    render(
      <AlertDialogProvider>
        <Modal isOpen onClose={onCloseModal} aria-label="Host window">
          <Modal.Body>
            <Trigger onDone={() => {}} />
          </Modal.Body>
        </Modal>
      </AlertDialogProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Raise alert' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(onCloseModal).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Host window' })).toBeInTheDocument();
  });
});
