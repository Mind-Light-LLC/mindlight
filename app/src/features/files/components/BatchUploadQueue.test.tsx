import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { classifyUpload } from '../upload/classifyUpload';
import {
  BatchUploadQueue,
  UploadStatusPill,
  uploadDestinationLabel,
  type StagedUploadItem,
} from './BatchUploadQueue';

function makeItem(name: string, overrides: Partial<StagedUploadItem> = {}): StagedUploadItem {
  const file = new File(['abc'], name, { type: 'application/pdf' });
  return {
    id: `id-${name}`,
    file,
    classification: classifyUpload({ fileName: name, mimeType: 'application/pdf' }),
    target: { discipline: 'finances', folder: 'budgets' },
    overridden: false,
    status: 'queued',
    errorMessage: null,
    ...overrides,
  };
}

describe('uploadDestinationLabel and UploadStatusPill', () => {
  it('formats Unfiled, discipline with folder, and discipline without known folder', () => {
    expect(uploadDestinationLabel({ discipline: null, folder: null })).toBe('Unfiled');
    expect(uploadDestinationLabel({ discipline: 'finances', folder: 'budgets' })).toBe(
      'Finances / Budgets',
    );
    expect(uploadDestinationLabel({ discipline: 'finances', folder: 'unknown' })).toBe('Finances');
  });

  it('renders each upload status label accurately', () => {
    const { rerender } = render(<UploadStatusPill status="queued" />);
    expect(screen.getByTestId('upload-item-status')).toHaveTextContent('Queued');

    rerender(<UploadStatusPill status="uploading" />);
    expect(screen.getByTestId('upload-item-status')).toHaveTextContent('Uploading');

    rerender(<UploadStatusPill status="saved" />);
    expect(screen.getByTestId('upload-item-status')).toHaveTextContent('Saved');

    rerender(<UploadStatusPill status="error" />);
    expect(screen.getByTestId('upload-item-status')).toHaveTextContent('Error');
  });
});

describe('BatchUploadQueue', () => {
  it('toggles inline destination editing, shows Adjusted indicator, removes queued items, and renders error alerts', () => {
    const onUpdateTarget = vi.fn();
    const onRemoveItem = vi.fn();

    render(
      <BatchUploadQueue
        uploading={false}
        onUpdateTarget={onUpdateTarget}
        onRemoveItem={onRemoveItem}
        items={[
          makeItem('budget.pdf', { overridden: true }),
          makeItem('saved.pdf', { status: 'saved' }),
          makeItem('broken.pdf', {
            status: 'error',
            errorMessage: 'File exceeds size limit.',
            target: { discipline: null, folder: null },
          }),
        ]}
      />,
    );

    expect(screen.getAllByTestId('staged-batch-item')).toHaveLength(3);
    expect(screen.getByText('Adjusted')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('File exceeds size limit.');

    // Saved item hides its Remove button and locks its destination pill.
    expect(screen.queryByRole('button', { name: 'Remove saved.pdf' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Destination for saved.pdf: Finances / Budgets' }),
    ).toBeDisabled();

    // Expand inline destination editor for budget.pdf, tweak folder, then collapse.
    const destBtn = screen.getByRole('button', {
      name: 'Destination for budget.pdf: Finances / Budgets',
    });
    fireEvent.click(destBtn);
    expect(destBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('combobox', { name: 'Discipline' }));
    fireEvent.click(screen.getByRole('option', { name: 'Unfiled' }));
    expect(onUpdateTarget).toHaveBeenCalledWith('id-budget.pdf', {
      discipline: null,
      folder: null,
    });

    fireEvent.click(destBtn);
    expect(destBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Remove broken.pdf' }));
    expect(onRemoveItem).toHaveBeenCalledWith('id-broken.pdf');
  });
});
