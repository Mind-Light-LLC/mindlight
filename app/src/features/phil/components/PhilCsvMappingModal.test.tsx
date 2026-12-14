import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PhilCsvMappingModal } from './PhilCsvMappingModal';

const base = {
  fileName: 'donors.csv',
  domain: 'donors' as const,
  headers: ['Name', 'Email'],
  sampleRows: [['Ada', 'ada@example.org']],
  rowCount: 42,
  errorCount: 3,
  onClose: vi.fn(),
};

describe('PhilCsvMappingModal', () => {
  it('renders summary, sample row, and nothing when closed', () => {
    const { rerender } = render(
      <PhilCsvMappingModal {...base} isOpen={false} onConfirm={vi.fn()} />,
    );
    expect(screen.queryByTestId('phil-csv-mapping-modal')).toBeNull();
    rerender(<PhilCsvMappingModal {...base} isOpen onConfirm={vi.fn()} />);
    expect(screen.getByTestId('phil-csv-file-name').textContent).toBe('donors.csv');
    expect(screen.getByTestId('phil-csv-row-count').textContent).toBe('42 rows');
    expect(screen.getByTestId('phil-csv-error-count').textContent).toBe('3 errors');
    expect(screen.getByText('ada@example.org')).toBeTruthy();
  });

  it('confirms only mapped columns', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<PhilCsvMappingModal {...base} isOpen onConfirm={onConfirm} />);
    const confirm = screen.getByTestId('phil-csv-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.click(screen.getByTestId('phil-csv-map-Email'));
    await user.click(screen.getByRole('option', { name: 'constituent.email' }));
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith([
      { domain: 'donors', sourceColumn: 'Email', target: 'constituent.email' },
    ]);
  });
});
