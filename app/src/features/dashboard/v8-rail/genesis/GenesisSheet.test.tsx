import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as philMod from '@features/phil';
import { GenesisSheet } from './GenesisSheet';

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

describe('GenesisSheet', () => {
  it('renders a non-modal role=dialog with aria-labelledby, closes on Escape/Cancel/Close, and creates with trimmed name', () => {
    const onClose = vi.fn();
    const onCreateGenesis = vi.fn();

    render(
      <GenesisSheet
        onClose={onClose}
        onCreate={vi.fn()}
        genesis={{ storeEnabled: false, onCreateGenesis }}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'New workspace' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(screen.queryByRole('tablist')).toBeNull();

    const createBtn = screen.getByTestId('grid-new-create');
    expect(createBtn).toBeDisabled();

    fireEvent.change(screen.getByTestId('grid-new-name'), {
      target: { value: '  Housing Placements  ' },
    });
    expect(createBtn).not.toBeDisabled();
    fireEvent.click(createBtn);
    expect(onCreateGenesis).toHaveBeenCalledWith({
      name: 'Housing Placements',
      iconId: 'housing',
      colorId: 'cyan',
    });

    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('grid-new-cancel'));
    fireEvent.click(screen.getByTestId('grid-new-close'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('switches between Describe and Store tabs and renders optional describeSlot and storeSlot', () => {
    render(
      <GenesisSheet
        onClose={vi.fn()}
        onCreate={vi.fn()}
        genesis={{ storeEnabled: true, onCreateGenesis: vi.fn() }}
        describeSlot={<div data-testid="custom-describe">Describe slot</div>}
        storeSlot={<div data-testid="custom-store">Store slot</div>}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'New workspace' });
    expect(dialog).toHaveAttribute('data-genesis-mode', 'describe');
    expect(screen.getByTestId('custom-describe')).toBeInTheDocument();
    expect(screen.queryByTestId('custom-store')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Start from one' }));
    expect(dialog).toHaveAttribute('data-genesis-mode', 'store');
    expect(screen.getByTestId('custom-store')).toBeInTheDocument();
    expect(screen.queryByTestId('custom-describe')).toBeNull();
  });

  it('renders StartFromOnePane by default on the Store tab and hands off to Describe without saving', () => {
    const onCreateGenesis = vi.fn();
    render(
      <GenesisSheet
        onClose={vi.fn()}
        onCreate={vi.fn()}
        genesis={{ storeEnabled: true, onCreateGenesis }}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Start from one' }));
    expect(screen.getByTestId('genesis-store-pane')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Food Pantry/i })).toBeInTheDocument();
    expect(
      screen.getByText('Nothing shared yet. Workspaces other nonprofits share will show up here.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use this workspace' }));
    expect(onCreateGenesis).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'New workspace' })).toHaveAttribute(
      'data-genesis-mode',
      'describe',
    );
    expect(screen.getByTestId('grid-new-name')).toHaveValue('Food Pantry');
  });

  it('infers CSV columns in Store mode via inferCsvStore, opens Phil CSV mapper, and creates a CSV Store workspace', async () => {
    const mapperSpy = vi.spyOn(philMod, 'openPhilCsvMapper').mockImplementation(() => {});
    const onCreateGenesis = vi.fn();

    render(
      <GenesisSheet
        onClose={vi.fn()}
        onCreate={vi.fn()}
        genesis={{ storeEnabled: true, onCreateGenesis }}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Start from one' }));
    const csvText = 'Grantee,Award Amount,Award Date\nBay Youth,$25000,2026-10-01\n';
    const csvFile = new File([csvText], 'grantee_awards.csv', { type: 'text/csv' });

    fireEvent.change(screen.getByTestId('genesis-store-csv-input'), {
      target: { files: [csvFile] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('genesis-store-csv-columns')).toHaveTextContent(
        'Award Amount (currency)',
      );
    });
    expect(screen.getByTestId('genesis-store-csv-columns')).toHaveTextContent('Award Date (date)');
    expect(screen.getByTestId('genesis-store-csv-name')).toHaveValue('Grantee Awards');

    fireEvent.click(screen.getByTestId('genesis-store-open-phil-mapper'));
    expect(mapperSpy).toHaveBeenCalledWith({
      fileName: 'grantee_awards.csv',
      csvText,
      rowCount: 1,
    });

    fireEvent.click(screen.getByTestId('genesis-store-create-csv'));
    expect(onCreateGenesis).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Grantee Awards',
        csvStore: expect.objectContaining({
          fileName: 'grantee_awards.csv',
          rowCount: 1,
        }),
      }),
    );
  });
});
