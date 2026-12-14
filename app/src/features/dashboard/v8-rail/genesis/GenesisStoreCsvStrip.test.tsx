import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GenesisStoreCsvStrip } from './GenesisStoreCsvStrip';

describe('GenesisStoreCsvStrip', () => {
  it('parses uploaded CSV files, previews inferred columns, and emits GenesisCreateInput', async () => {
    const onCreateGenesis = vi.fn();
    const { container } = render(
      <GenesisStoreCsvStrip orgName="Oak Street" onCreateGenesis={onCreateGenesis} />,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const csvFile = new File(['Partner,Amount\nBay Civic,$5000'], 'grant_partners.csv', {
      type: 'text/csv',
    });
    Object.defineProperty(csvFile, 'text', {
      value: async () => 'Partner,Amount\nBay Civic,$5000',
    });

    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue('Grant Partners')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('genesis-store-create-csv'));
    expect(onCreateGenesis).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Grant Partners',
        csvStore: expect.objectContaining({ fileName: 'grant_partners.csv', rowCount: 1 }),
      }),
    );
  });
});
