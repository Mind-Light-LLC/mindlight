import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { classifyUpload } from '../upload/classifyUpload';
import type { StagedUploadItem } from './BatchUploadQueue';
import { SingleStagedUploadView, UploadDropzoneView } from './UploadModalViews';

function makeStagedItem(overrides: Partial<StagedUploadItem> = {}): StagedUploadItem {
  const file = new File(['sample'], '2026 Grant Proposal.pdf', { type: 'application/pdf' });
  const classification = classifyUpload({ fileName: file.name, mimeType: file.type });
  return {
    id: 'item-1',
    file,
    classification,
    target: { discipline: 'development', folder: 'grant-proposals' },
    overridden: false,
    status: 'queued',
    errorMessage: null,
    ...overrides,
  };
}

describe('SingleStagedUploadView', () => {
  it('renders proposed classification, status pill, and triggers reset, addMore, updateTarget, and confirm', () => {
    const onReset = vi.fn();
    const onAddMore = vi.fn();
    const onUpdateTarget = vi.fn();
    const onConfirm = vi.fn();

    render(
      <SingleStagedUploadView
        item={makeStagedItem()}
        inFlight={false}
        onReset={onReset}
        onAddMore={onAddMore}
        onUpdateTarget={onUpdateTarget}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByTestId('staged-file-name')).toHaveTextContent('2026 Grant Proposal.pdf');
    expect(screen.getByTestId('upload-item-status')).toHaveTextContent('Queued');
    expect(screen.getByTestId('upload-classification')).toHaveTextContent(
      'Filing under Development / Grant proposals',
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Discipline' }));
    fireEvent.click(screen.getByRole('option', { name: 'Finances' }));
    expect(onUpdateTarget).toHaveBeenCalledWith(
      expect.objectContaining({ discipline: 'finances' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pick a different file' }));
    expect(onReset).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Add more files' }));
    expect(onAddMore).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: 'Upload to Development / Grant proposals' }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows manual override copy and disables buttons while an upload is in flight', () => {
    render(
      <SingleStagedUploadView
        item={makeStagedItem({
          overridden: true,
          status: 'uploading',
          target: { discipline: null, folder: null },
          classification: classifyUpload({ fileName: 'scan.pdf', mimeType: 'application/pdf' }),
        })}
        inFlight
        onReset={vi.fn()}
        onAddMore={vi.fn()}
        onUpdateTarget={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByTestId('upload-classification')).toHaveTextContent(
      'You moved this to Unfiled. That is where it will be saved.',
    );
    expect(screen.getByRole('button', { name: 'Uploading...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pick a different file' })).toBeDisabled();
  });
});

describe('UploadDropzoneView', () => {
  it('handles drag hover state, file drops, and Choose file button clicks', () => {
    const onFilesDropped = vi.fn();
    const onChooseClick = vi.fn();

    render(<UploadDropzoneView onFilesDropped={onFilesDropped} onChooseClick={onChooseClick} />);

    const dropzone = screen.getByTestId('files-upload-dropzone');
    fireEvent.dragOver(dropzone);
    expect(dropzone.style.background).toContain('rgba(15, 23, 42, 0.04)');

    fireEvent.dragLeave(dropzone);
    expect(dropzone.style.background).toBe('transparent');

    const files = [new File(['a'], 'one.pdf'), new File(['b'], 'two.xlsx')];
    fireEvent.drop(dropzone, { dataTransfer: { files } });
    expect(onFilesDropped).toHaveBeenCalledWith(files);

    fireEvent.click(screen.getByRole('button', { name: 'Choose file' }));
    expect(onChooseClick).toHaveBeenCalledTimes(1);
  });
});
