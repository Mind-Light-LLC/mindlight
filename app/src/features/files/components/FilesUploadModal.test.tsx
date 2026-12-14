import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { FilesUploadModal } from './FilesUploadModal';

/**
 * The upload dialog, on the two things that broke it in front of a customer.
 *
 * LAYERING: it has to escape the workspace's stacking context, which means a
 * portal to `document.body`, and it has to outrank the Files window it is opened
 * from, which means the shared `workspaceDialog` rung rather than a number typed
 * in locally. Both are asserted structurally, because jsdom does not paint.
 *
 * FILING: the classified destination is a proposal, and the user's correction is
 * what actually gets uploaded.
 */

function makeFile(name: string, type = 'application/pdf'): File {
  return new File(['x'], name, { type });
}

function renderModal(overrides: Partial<React.ComponentProps<typeof FilesUploadModal>> = {}) {
  const onUpload = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  const utils = render(
    <FilesUploadModal
      open
      uploading={false}
      error={null}
      onClose={onClose}
      onUpload={onUpload}
      {...overrides}
    />,
  );
  return { ...utils, onUpload, onClose };
}

async function chooseFile(file: File) {
  const input = screen.getByLabelText('Choose a file to upload');
  fireEvent.change(input, { target: { files: [file] } });
  await screen.findByTestId('staged-file-name');
}

/** Open the CustomSelect with the given label and click one of its options. */
function pickOption(selectLabel: string, optionLabel: string) {
  fireEvent.click(screen.getByRole('combobox', { name: selectLabel }));
  fireEvent.click(screen.getByRole('option', { name: optionLabel }));
}

describe('FilesUploadModal layering', () => {
  it('portals to document.body instead of rendering inside the page', () => {
    const { container } = renderModal();
    const dialog = screen.getByTestId('files-upload-modal');
    // Nothing in the caller's subtree: the caller sits inside <main>, which is
    // a stacking context (position: relative; z-index: 1) that no z-index can
    // climb out of. The portal is the fix; the number alone never was.
    expect(container).toBeEmptyDOMElement();
    expect(dialog.parentElement).toBe(document.body);
  });

  it('sits on the shared token rung, above the workspace window that opened it', () => {
    renderModal();
    const dialog = screen.getByTestId('files-upload-modal');
    expect(dialog.style.zIndex).toBe(String(zIndex.workspaceDialog));
    expect(zIndex.workspaceDialog).toBeGreaterThan(zIndex.workspaceWindow);
  });

  it('renders nothing at all while closed', () => {
    renderModal({ open: false });
    expect(screen.queryByTestId('files-upload-modal')).toBeNull();
  });
});

/** The Modal contract (D1.1a): labelled card, Escape-owned, focus trapped. */
describe('FilesUploadModal contract', () => {
  it('is a labelled modal dialog that takes focus on open', () => {
    renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Upload file' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape while an upload is in flight, as the backdrop already did', () => {
    const { onClose } = renderModal({ uploading: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const close = screen.getByRole('button', { name: 'Close upload' });
    const choose = screen.getByRole('button', { name: 'Choose file' });
    choose.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(choose).toHaveFocus();
  });
});

describe('FilesUploadModal auto-filing', () => {
  it('proposes a destination from the file name, with no picking', async () => {
    renderModal();
    await chooseFile(makeFile('2026 Grant Proposal - Hearst Foundation.pdf'));
    expect(screen.getByTestId('upload-classification')).toHaveTextContent(
      'Filing under Development / Grant proposals',
    );
    expect(
      screen.getByRole('button', { name: /Upload to Development \/ Grant proposals/ }),
    ).toBeInTheDocument();
  });

  it('proposes Unfiled, and says why, when it cannot tell', async () => {
    renderModal();
    await chooseFile(makeFile('IMG_4821.jpg', 'image/jpeg'));
    const line = screen.getByTestId('upload-classification');
    expect(line).toHaveTextContent('Filing under Unfiled');
    expect(line).toHaveTextContent(/rather than be filed on a guess/);
  });

  it('uploads to the classified destination on confirm', async () => {
    const { onUpload } = renderModal();
    await chooseFile(makeFile('FY26 Budget.xlsx', 'application/vnd.ms-excel'));
    fireEvent.click(screen.getByRole('button', { name: /^Upload to/ }));
    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith(expect.any(File), {
        discipline: 'finances',
        folder: 'budgets',
      }),
    );
  });

  it('uploads an unclassifiable file as Unfiled rather than a default discipline', async () => {
    const { onUpload } = renderModal();
    await chooseFile(makeFile('scan001.pdf'));
    fireEvent.click(screen.getByRole('button', { name: /^Upload to Unfiled/ }));
    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith(expect.any(File), {
        discipline: null,
        folder: null,
      }),
    );
  });
});

describe('FilesUploadModal manual override', () => {
  it('lets the user correct the classifier, and uploads the correction', async () => {
    const { onUpload } = renderModal();
    await chooseFile(makeFile('2026 Grant Proposal - Hearst Foundation.pdf'));

    pickOption('Discipline', 'Finances');
    pickOption('Folder', 'Budgets');

    // The correction is stated back, so the user can see it took.
    expect(screen.getByTestId('upload-classification')).toHaveTextContent(
      'You moved this to Finances / Budgets',
    );

    fireEvent.click(screen.getByRole('button', { name: /^Upload to Finances \/ Budgets/ }));
    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith(expect.any(File), {
        discipline: 'finances',
        folder: 'budgets',
      }),
    );
  });

  it('lets the user send a confidently classified file to Unfiled', async () => {
    const { onUpload } = renderModal();
    await chooseFile(makeFile('FY26 Budget.xlsx', 'application/vnd.ms-excel'));

    pickOption('Discipline', 'Unfiled');
    // The folder field goes away: Unfiled has no shelves.
    expect(screen.queryByRole('option', { name: 'Folder' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Upload to Unfiled/ }));
    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith(expect.any(File), {
        discipline: null,
        folder: null,
      }),
    );
  });
});

describe('FilesUploadModal multi-file batch upload', () => {
  it('auto-classifies a dropped multi-file batch and uploads all files at once', async () => {
    const { onUpload, onClose } = renderModal();
    const dropzone = screen.getByTestId('files-upload-dropzone');
    const files = [
      makeFile('FY26 Budget.xlsx', 'application/vnd.ms-excel'),
      makeFile('2026 Grant Proposal - Hearst.pdf', 'application/pdf'),
      makeFile('scan001.pdf', 'application/pdf'),
    ];

    fireEvent.drop(dropzone, { dataTransfer: { files } });

    const rows = await screen.findAllByTestId('staged-batch-item');
    expect(rows).toHaveLength(3);
    expect(screen.getAllByTestId('upload-item-status').map((el) => el.textContent)).toEqual([
      'Queued',
      'Queued',
      'Queued',
    ]);

    // Inline tweak on the third file without blocking the other two.
    fireEvent.click(screen.getByRole('button', { name: /Destination for scan001\.pdf: Unfiled/i }));
    pickOption('Discipline', 'Programs');

    fireEvent.click(screen.getByRole('button', { name: 'Upload 3 files' }));

    await waitFor(() => expect(onUpload).toHaveBeenCalledTimes(3));
    expect(onUpload).toHaveBeenNthCalledWith(1, files[0], {
      discipline: 'finances',
      folder: 'budgets',
    });
    expect(onUpload).toHaveBeenNthCalledWith(2, files[1], {
      discipline: 'development',
      folder: 'grant-proposals',
    });
    expect(onUpload).toHaveBeenNthCalledWith(3, files[2], {
      discipline: 'programs',
      folder: expect.any(String),
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('tracks Saved vs Error per file when one upload in a batch fails', async () => {
    const onUpload = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const { onClose } = renderModal({ onUpload });

    const input = screen.getByLabelText('Choose a file to upload');
    expect(input).toHaveAttribute('multiple');
    fireEvent.change(input, {
      target: {
        files: [makeFile('FY26 Budget.xlsx'), makeFile('Broken.pdf')],
      },
    });

    await screen.findAllByTestId('staged-batch-item');
    fireEvent.click(screen.getByRole('button', { name: 'Upload 2 files' }));

    await waitFor(() =>
      expect(screen.getAllByTestId('upload-item-status').map((el) => el.textContent)).toEqual([
        'Saved',
        'Error',
      ]),
    );
    expect(onClose).not.toHaveBeenCalled();

    // Retrying uploads only the remaining failed file.
    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 file' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onUpload).toHaveBeenCalledTimes(3);
  });
});
