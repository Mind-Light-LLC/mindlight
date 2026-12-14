import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SheetAttachmentRow } from './SheetAttachmentRow';

describe('SheetAttachmentRow', () => {
  it('renders empty state with attach button and invokes onPick when a file is chosen', () => {
    const onPick = vi.fn();
    render(
      <SheetAttachmentRow
        file={null}
        onPick={onPick}
        onRemove={vi.fn()}
        error={null}
        busy={false}
      />,
    );

    expect(screen.getByText('Bring the sheet you use today')).toBeInTheDocument();
    expect(screen.getByTestId('genesis-sheet-pick')).toBeInTheDocument();

    const csv = new File(['Name,Phone\nOak,510-555-0101'], 'landlords.csv', {
      type: 'text/csv',
    });
    fireEvent.change(screen.getByTestId('genesis-sheet-input'), {
      target: { files: [csv] },
    });
    expect(onPick).toHaveBeenCalledWith(csv);
  });

  it('renders attached file chip, removes on click, and displays error or notice', () => {
    const onRemove = vi.fn();
    render(
      <SheetAttachmentRow
        file={{ name: 'Landlords.xlsx', rowCount: 214, columnCount: 6 }}
        onPick={vi.fn()}
        onRemove={onRemove}
        error="Phil could not read that file. Use an Excel or CSV file."
        notice="That sheet has more than 40 columns. Phil used the first 40."
        busy={false}
      />,
    );

    expect(screen.getByText('Landlords.xlsx')).toBeInTheDocument();
    expect(screen.getByText('214 rows, 6 columns')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Phil could not read that file');
    expect(screen.getByRole('status')).toHaveTextContent('more than 40 columns');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Landlords.xlsx' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
