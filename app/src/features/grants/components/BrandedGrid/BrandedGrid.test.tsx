import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { BrandedGrid } from './BrandedGrid';
import type { ColumnSchema, RowData } from './brandedGridTypes';

const budgetColumns: ColumnSchema[] = [
  { key: 'line_item', label: 'Line Item', type: 'text' },
  { key: 'requested', label: 'Amount Requested', type: 'currency', totals: true },
  { key: 'fte', label: 'FTE %', type: 'percent', totals: true },
];

const budgetRows: RowData[] = [
  { line_item: { raw: 'Salaries' }, requested: { raw: '50000' }, fte: { raw: '75' } },
  { line_item: { raw: 'Equipment' }, requested: { raw: '12000.5' }, fte: { raw: '25' } },
];

describe('BrandedGrid', () => {
  it('renders the empty state when there are no columns', () => {
    render(<BrandedGrid columns={[]} rows={[]} />);
    expect(screen.getByTestId('branded-grid-empty')).toBeInTheDocument();
  });

  it('renders headers and rows', () => {
    render(<BrandedGrid columns={budgetColumns} rows={budgetRows} />);
    expect(screen.getByTestId('grid-header-line_item')).toHaveTextContent('Line Item');
    expect(screen.getByTestId('grid-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('grid-row-1')).toBeInTheDocument();
  });

  it('formats currency values for display', () => {
    render(<BrandedGrid columns={budgetColumns} rows={budgetRows} editable={false} />);
    // 50000 -> $50,000 (no cents because integer)
    expect(screen.getByTestId('grid-cell-0-requested')).toHaveTextContent('$50,000');
    // 12000.5 -> $12,000.50
    expect(screen.getByTestId('grid-cell-1-requested')).toHaveTextContent('$12,000.50');
  });

  it('formats CAD when the grid is given that currency', () => {
    render(
      <BrandedGrid columns={budgetColumns} rows={budgetRows} editable={false} currency="CAD" />,
    );
    const cell = screen.getByTestId('grid-cell-0-requested').textContent ?? '';
    expect(cell).toContain('50,000');
    expect(cell).toContain('CAD');
    expect(cell).not.toBe('$50,000');
  });

  it('computes totals for totals:true numeric columns', () => {
    render(<BrandedGrid columns={budgetColumns} rows={budgetRows} />);
    // 50000 + 12000.5 = 62000.5 -> $62,000.50
    expect(screen.getByTestId('grid-total-requested')).toHaveTextContent('$62,000.50');
    // 75 + 25 = 100 -> 100%
    expect(screen.getByTestId('grid-total-fte')).toHaveTextContent('100%');
  });

  it('does not render a totals footer when no column opts in', () => {
    const cols: ColumnSchema[] = [{ key: 'note', label: 'Note', type: 'text' }];
    const rows: RowData[] = [{ note: { raw: 'hello' } }];
    render(<BrandedGrid columns={cols} rows={rows} />);
    expect(screen.queryByTestId('branded-grid-totals')).not.toBeInTheDocument();
  });

  it('commits a cell edit via onCellChange on blur', () => {
    const onCellChange = vi.fn();
    render(<BrandedGrid columns={budgetColumns} rows={budgetRows} onCellChange={onCellChange} />);

    // Click the display button to enter edit mode, then change + blur.
    fireEvent.click(screen.getByTestId('grid-cell-display-0-line_item'));
    const input = screen.getByTestId('grid-cell-input-0-line_item') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Personnel' } });
    fireEvent.blur(input);

    expect(onCellChange).toHaveBeenCalledWith(0, 'line_item', 'Personnel');
  });

  it('does not call onCellChange when the value is unchanged', () => {
    const onCellChange = vi.fn();
    render(<BrandedGrid columns={budgetColumns} rows={budgetRows} onCellChange={onCellChange} />);
    fireEvent.click(screen.getByTestId('grid-cell-display-0-line_item'));
    const input = screen.getByTestId('grid-cell-input-0-line_item') as HTMLInputElement;
    fireEvent.blur(input);
    expect(onCellChange).not.toHaveBeenCalled();
  });

  it('renders trailing row controls when provided', () => {
    render(
      <BrandedGrid
        columns={budgetColumns}
        rows={budgetRows}
        renderRowControls={(i) => <button data-testid={`ctrl-${i}`}>x</button>}
      />,
    );
    expect(screen.getByTestId('ctrl-0')).toBeInTheDocument();
    expect(screen.getByTestId('ctrl-1')).toBeInTheDocument();
  });
});
