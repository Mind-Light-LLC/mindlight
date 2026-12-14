import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfirmDialogProvider, useConfirmDialog } from './ConfirmDialog';
import { Modal } from './Modal';
import { resetOverlayRuntime } from './modal/overlayRuntime';

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

const TestComponent = ({ onResult }: { onResult: (res: boolean) => void }) => {
  const confirm = useConfirmDialog();

  const handleAction = async () => {
    const result = await confirm({
      title: 'Execute Action?',
      message: 'This will perform a sensitive operation.',
      confirmLabel: 'Proceed',
      cancelLabel: 'Go Back',
    });
    onResult(result);
  };

  return <button onClick={handleAction}>Trigger Action</button>;
};

describe('ConfirmDialog Integration Flow', () => {
  it('should wait for user confirmation and resolve correctly', async () => {
    const onResult = vi.fn();

    render(
      <ConfirmDialogProvider>
        <TestComponent onResult={onResult} />
      </ConfirmDialogProvider>,
    );

    // 1. Initial State
    const trigger = screen.getByText('Trigger Action');
    fireEvent.click(trigger);

    // 2. Verify Dialog Appears
    expect(await screen.findByText('Execute Action?')).toBeDefined();
    expect(screen.getByText('This will perform a sensitive operation.')).toBeDefined();

    // 3. Confirm the Action
    const confirmBtn = screen.getByText('Proceed');
    fireEvent.click(confirmBtn);

    // 4. Verify Result
    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(true);
    });

    // 5. Verify Dialog is Closd
    await waitFor(() => {
      expect(screen.queryByText('Execute Action?')).toBeNull();
    });
  });

  it('should resolve to false when cancelled', async () => {
    const onResult = vi.fn();

    render(
      <ConfirmDialogProvider>
        <TestComponent onResult={onResult} />
      </ConfirmDialogProvider>,
    );

    fireEvent.click(screen.getByText('Trigger Action'));

    // Cancel the Action
    const cancelBtn = await screen.findByText('Go Back');
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(false);
    });
  });
});

/** The Modal contract (D1.1a): labelled, Escape-owned, focus trapped and restored. */
describe('ConfirmDialog contract', () => {
  function open() {
    const onResult = vi.fn();
    render(
      <ConfirmDialogProvider>
        <TestComponent onResult={onResult} />
      </ConfirmDialogProvider>,
    );
    const trigger = screen.getByText('Trigger Action');
    trigger.focus();
    fireEvent.click(trigger);
    return { trigger, onResult };
  }

  it('is a labelled modal dialog that takes focus on open', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Execute Action?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
  });

  it('cancels on Escape, resolving false', async () => {
    const { onResult } = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });

  it('keeps Tab inside the dialog', () => {
    open();
    const cancel = screen.getByRole('button', { name: 'Go Back' });
    const confirm = screen.getByRole('button', { name: 'Proceed' });
    confirm.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(cancel).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    const { trigger } = open();
    expect(trigger).not.toHaveFocus();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Proceed' }));
    });
    expect(trigger).toHaveFocus();
  });

  it('owns Escape when raised from inside a Modal, leaving the Modal open', async () => {
    const onCloseModal = vi.fn();
    const onResult = vi.fn();
    render(
      <ConfirmDialogProvider>
        <Modal isOpen onClose={onCloseModal} aria-label="Host window">
          <Modal.Body>
            <TestComponent onResult={onResult} />
          </Modal.Body>
        </Modal>
      </ConfirmDialogProvider>,
    );
    fireEvent.click(screen.getByText('Trigger Action'));
    expect(screen.getByRole('dialog', { name: 'Execute Action?' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(onCloseModal).not.toHaveBeenCalled();
  });
});
