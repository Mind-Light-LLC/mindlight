import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import VolunteerImportModal from './VolunteerImportModal';

const handleClose = vi.fn();

vi.mock('./components/import-modal/useVolunteerImportModalController', () => ({
  useVolunteerImportModalController: ({ onClose }: { onClose: () => void }) => ({
    data: null,
    result: null,
    error: null,
    importMode: 'csv',
    setImportMode: vi.fn(),
    clearError: vi.fn(),
    handleClose: () => {
      handleClose();
      onClose();
    },
  }),
}));
vi.mock('./components/import-modal/ModeTabs', () => ({
  ModeTabs: () => <button type="button">Upload a file</button>,
}));
vi.mock('./components/import-modal/FileUploadDropzone', () => ({
  FileUploadDropzone: () => <button type="button">Choose file</button>,
}));
vi.mock('./components/import-modal/GoogleSheetsPanel', () => ({ GoogleSheetsPanel: () => null }));
vi.mock('./components/import-modal/FieldMappingStep', () => ({ FieldMappingStep: () => null }));
vi.mock('./components/import-modal/ImportSuccess', () => ({ ImportSuccess: () => null }));
vi.mock('./components/import-modal/ModalError', () => ({ ModalError: () => null }));

/** The volunteer import dialog on the Modal contract (D1.1b). */

beforeEach(() => {
  handleClose.mockClear();
  resetOverlayRuntime();
});
afterEach(() => resetOverlayRuntime());

function renderModal(overrides: Partial<React.ComponentProps<typeof VolunteerImportModal>> = {}) {
  const onClose = vi.fn();
  const utils = render(
    <VolunteerImportModal isOpen onClose={onClose} nonprofitId="np-1" {...overrides} />,
  );
  return { ...utils, onClose };
}

describe('VolunteerImportModal contract', () => {
  it('renders nothing while closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Import Volunteers' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape through the controller reset', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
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
            Import volunteers
          </button>
          <VolunteerImportModal isOpen={open} onClose={() => setOpen(false)} nonprofitId="np-1" />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Import volunteers' });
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
