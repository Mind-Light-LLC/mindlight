import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import FileSelectionModal from './FileSelectionModal';
import { MAX_CHAT_FILE_SIZE } from './fileSelectionModalParts';

vi.mock('@api', () => ({
  uploadWorkspaceFile: vi.fn(),
  resolveNonprofitAssetUrl: vi.fn(),
  grantsApi: { listKnowledgeBase: vi.fn(async () => ({ data: [], error: null })) },
}));
vi.mock('@lib/uploadGuard', () => ({
  validateFile: () => ({ valid: true }),
  MAX_WORKSPACE_FILE_SIZE: 1,
}));
vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => vi.fn() }));
// The receipt door (DR-007), mocked at the module boundary: the modal hands it
// to the upload guard, which this test mocks, so nothing here reaches it.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ error: vi.fn(), info: vi.fn() }),
}));

/** The chat attachment picker on the Modal contract (D1.1c). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(onClose = vi.fn()) {
  const utils = render(
    <FileSelectionModal isOpen onClose={onClose} nonprofitId="org-1" onSelect={vi.fn()} />,
  );
  return { ...utils, onClose };
}

describe('FileSelectionModal contract', () => {
  it('renders nothing while closed', () => {
    render(
      <FileSelectionModal
        isOpen={false}
        onClose={vi.fn()}
        nonprofitId="org-1"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Attach Files' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('closes on Escape and on the scrim', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('file-selection-scrim'));
    expect(onClose).toHaveBeenCalledTimes(2);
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
            Attach
          </button>
          <FileSelectionModal
            isOpen={open}
            onClose={() => setOpen(false)}
            nonprofitId="org-1"
            onSelect={vi.fn()}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Attach' });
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

  it('allows attaching a large file via Cloud Link (Google Drive, Dropbox, OneDrive)', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<FileSelectionModal isOpen onClose={onClose} nonprofitId="org-1" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Cloud Link' }));
    const urlInput = screen.getByLabelText('Cloud file URL');
    const nameInput = screen.getByLabelText('Display title (optional)');

    fireEvent.change(urlInput, {
      target: { value: 'https://drive.google.com/file/d/123456/view' },
    });
    fireEvent.change(nameInput, {
      target: { value: 'Gala Rough Cut v3 (4.2 GB)' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Attach Link' }));

    expect(onSelect).toHaveBeenCalledWith({
      name: 'Google Drive: Gala Rough Cut v3 (4.2 GB)',
      url: 'https://drive.google.com/file/d/123456/view',
      type: 'text/uri-list',
      size: 0,
      source: 'cloud_link',
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('rejects non-HTTPS cloud links with an alert message', () => {
    const onSelect = vi.fn();
    render(<FileSelectionModal isOpen onClose={vi.fn()} nonprofitId="org-1" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Cloud Link' }));
    fireEvent.change(screen.getByLabelText('Cloud file URL'), {
      target: { value: 'http://insecure.example.com/file.zip' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Attach Link' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only secure https:// links can be attached.',
    );
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('sets direct Team Chat upload limit to 100 MB', () => {
    expect(MAX_CHAT_FILE_SIZE).toBe(100 * 1024 * 1024);
  });
});
