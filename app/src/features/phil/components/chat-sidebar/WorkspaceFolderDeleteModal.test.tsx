import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { WorkspaceFolderDeleteModal } from './WorkspaceFolderDeleteModal';

/** The folder removal dialog on the Modal contract (D1.1c). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(conversationCount = 2, onClose = vi.fn()) {
  const onConfirmDisposition = vi.fn();
  const utils = render(
    <WorkspaceFolderDeleteModal
      open
      folderLabel="Grants"
      conversationCount={conversationCount}
      onClose={onClose}
      onConfirmEmptyFolder={vi.fn()}
      onConfirmDisposition={onConfirmDisposition}
    />,
  );
  return { ...utils, onClose, onConfirmDisposition };
}

describe('WorkspaceFolderDeleteModal contract', () => {
  it('renders nothing while closed', () => {
    render(
      <WorkspaceFolderDeleteModal
        open={false}
        folderLabel="Grants"
        conversationCount={0}
        onClose={vi.fn()}
        onConfirmEmptyFolder={vi.fn()}
        onConfirmDisposition={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: /Delete folder .Grants./ });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(
      screen.getByRole('button', { name: 'Delete folder and all conversations' }),
    ).toHaveFocus();
  });

  it('closes on Escape and on the scrim, and keeps the wording', () => {
    const { onClose, onConfirmDisposition } = renderModal();
    expect(screen.getByText(/This folder contains 2 conversations/)).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirmDisposition).not.toHaveBeenCalled();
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
            Remove folder
          </button>
          <WorkspaceFolderDeleteModal
            open={open}
            folderLabel="Grants"
            conversationCount={0}
            onClose={() => setOpen(false)}
            onConfirmEmptyFolder={() => setOpen(false)}
            onConfirmDisposition={vi.fn()}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Remove folder' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog', { name: /Remove folder .Grants./ })).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
