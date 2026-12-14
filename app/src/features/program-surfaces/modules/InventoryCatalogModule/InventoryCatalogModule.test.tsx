import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const listRecordsForModule = vi.fn();
const createRecord = vi.fn();
const updateRecord = vi.fn();
const removeRecord = vi.fn();

vi.mock('@api', () => ({
  listRecordsForModule: (...args: unknown[]) => listRecordsForModule(...args),
  createRecord: (...args: unknown[]) => createRecord(...args),
  updateRecord: (...args: unknown[]) => updateRecord(...args),
  removeRecord: (...args: unknown[]) => removeRecord(...args),
}));

import { InventoryCatalogModule } from './InventoryCatalogModule';

const moduleDef = {
  id: 'inv-1',
  type: 'inventory_catalog' as const,
  title: 'Pantry inventory',
  layout: 'full' as const,
  config: { unitLabel: 'meals', directions: ['inbound', 'outbound'] },
  visibility: 'staff' as const,
};

beforeEach(() => {
  listRecordsForModule.mockResolvedValue({ data: [], error: null });
  createRecord.mockResolvedValue({
    data: {
      id: 'r1',
      nonprofit_id: 'np-1',
      program_id: 'p1',
      module_id: 'inv-1',
      module_type: 'inventory_catalog',
      data: { name: 'Canned soup', quantity: 12, unit: 'meals', direction: 'inbound' },
      sort_order: 0,
      created_by: 'u1',
      created_at: '',
      updated_at: '',
    },
    error: null,
  });
});

afterEach(() => vi.clearAllMocks());

describe('InventoryCatalogModule', () => {
  it('shows an honest empty state and the add form', async () => {
    render(<InventoryCatalogModule module={moduleDef} programId="p1" nonprofitId="np-1" />);
    expect(await screen.findByTestId('inventory-add-form')).toBeDefined();
    // findByText, not getByText. The add form mounts outside the loading branch,
    // so awaiting it proves nothing about the records fetch: the module can still
    // be rendering "Loading records" when this line runs. That race is what made
    // this test fail on release and block the batch.
    expect(await screen.findByText(/No meals yet/i)).toBeDefined();
  });

  it('creates a record from the form and lists it', async () => {
    render(<InventoryCatalogModule module={moduleDef} programId="p1" nonprofitId="np-1" />);
    await screen.findByTestId('inventory-add-form');

    fireEvent.change(screen.getByLabelText('Item name'), { target: { value: 'Canned soup' } });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    await waitFor(() => expect(createRecord).toHaveBeenCalledTimes(1));
    expect(createRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        program_id: 'p1',
        nonprofit_id: 'np-1',
        module_id: 'inv-1',
        module_type: 'inventory_catalog',
        data: expect.objectContaining({ name: 'Canned soup', quantity: 12, direction: 'inbound' }),
      }),
    );
    expect(await screen.findByTestId('inventory-row')).toBeDefined();
  });
});
