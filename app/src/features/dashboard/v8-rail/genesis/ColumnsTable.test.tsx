import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SheetColumn } from './genesisTypes';
import { ColumnsTable, MAX_GENESIS_COLUMNS_SHOWN } from './ColumnsTable';

const SAMPLE_COLUMNS: readonly SheetColumn[] = [
  { header: 'Name', type: 'text', audience: 'all_allowed' },
  { header: 'Phone', type: 'phone', audience: 'staff_and_up' },
  {
    header: 'Status',
    type: 'choice',
    audience: 'all_allowed',
    choiceOptions: ['Active', 'Paused', 'Do not use', 'Pending', 'Archived'],
  },
  { header: 'Notes', type: 'long_text', audience: 'directors_and_up' },
];

describe('ColumnsTable', () => {
  it('renders unique accessible names, lock state by audience, choice pills cap, and dispatches edits', () => {
    const onChange = vi.fn();
    render(
      <ColumnsTable
        columns={SAMPLE_COLUMNS}
        fileName="Landlords.xlsx"
        sheetName="Sheet1"
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('group', { name: 'Columns from Landlords.xlsx' })).toBeInTheDocument();
    expect(screen.getByText('Read from Sheet1, nothing imported yet')).toBeInTheDocument();

    const phoneAudience = screen.getByRole('combobox', { name: 'Who can see Phone' });
    expect(phoneAudience.closest('[data-locked]')).toHaveAttribute('data-locked', 'true');

    const nameAudience = screen.getByRole('combobox', { name: 'Who can see Name' });
    expect(nameAudience.closest('[data-locked]')).toHaveAttribute('data-locked', 'false');

    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Do not use')).toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Type for Name' }));
    fireEvent.click(screen.getByRole('option', { name: 'Long text' }));
    expect(onChange).toHaveBeenCalledWith(0, {
      header: 'Name',
      type: 'long_text',
      audience: 'all_allowed',
    });

    fireEvent.click(phoneAudience);
    fireEvent.click(screen.getByRole('option', { name: 'Leadership only' }));
    expect(onChange).toHaveBeenCalledWith(1, {
      header: 'Phone',
      type: 'phone',
      audience: 'leadership_only',
    });
  });

  it('caps rendered columns at MAX_GENESIS_COLUMNS_SHOWN and displays hidden count', () => {
    const columns: SheetColumn[] = Array.from(
      { length: MAX_GENESIS_COLUMNS_SHOWN + 5 },
      (_, idx) => ({
        header: `Column ${idx + 1}`,
        type: 'text',
        audience: 'all_allowed',
      }),
    );

    render(
      <ColumnsTable columns={columns} fileName="Wide.xlsx" sheetName="Sheet1" onChange={vi.fn()} />,
    );

    expect(screen.getByTestId('genesis-columns-more')).toHaveTextContent('and 5 more columns');
    expect(screen.queryByRole('textbox', { name: 'Column name, Column 41' })).toBeNull();
  });
});
