import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useProgramOperatingRoomData } from './useProgramOperatingRoomData';

const apiMocks = vi.hoisted(() => ({
  listRecordsForProgram: vi.fn(),
  updateRecord: vi.fn(),
  removeRecord: vi.fn(),
  listChannels: vi.fn(),
  listMealConnectInventory: vi.fn(),
  processMealConnectPickup: vi.fn(),
}));

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    listRecordsForProgram: (...args: unknown[]) => apiMocks.listRecordsForProgram(...args),
    updateRecord: (...args: unknown[]) => apiMocks.updateRecord(...args),
    removeRecord: (...args: unknown[]) => apiMocks.removeRecord(...args),
    listMealConnectInventory: (...args: unknown[]) => apiMocks.listMealConnectInventory(...args),
    processMealConnectPickup: (...args: unknown[]) => apiMocks.processMealConnectPickup(...args),
    programFieldChannelsApi: {
      list: (...args: unknown[]) => apiMocks.listChannels(...args),
    },
  };
});

describe('useProgramOperatingRoomData', () => {
  it('loads deduplicated pantry and program records and supports confirm, adjust, and remove', async () => {
    const rec = {
      id: 'rec-1',
      nonprofit_id: 'org-1',
      program_id: 'p1',
      module_id: 'm1',
      module_type: 'inventory_catalog',
      sort_order: 0,
      created_by: 'u1',
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
      data: { name: 'Bananas', quantity: 5, unit: 'cases', confirmed: false },
    };
    apiMocks.listRecordsForProgram.mockResolvedValue({ data: [rec], error: null });
    apiMocks.listChannels.mockResolvedValue({ data: [], error: null });
    apiMocks.listMealConnectInventory.mockResolvedValue({
      pickups: [],
      donorSites: [],
      donorSitesCount: 0,
      error: null,
    });
    apiMocks.updateRecord.mockResolvedValue({ data: rec, error: null });
    apiMocks.removeRecord.mockResolvedValue({ error: null });

    const programs = [
      { id: 'p1', name: 'Food Distribution' },
      { id: 'p2', name: 'Food-Waste Education' },
    ];
    const { result } = renderHook(() =>
      useProgramOperatingRoomData({ programs, activeProgram: programs[0] }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.pantryRecords).toHaveLength(1);

    await act(async () => {
      await result.current.confirmCount(rec);
      await result.current.adjustQuantity(rec, 8);
      await result.current.removeRecord(rec);
    });

    expect(apiMocks.updateRecord).toHaveBeenCalledTimes(2);
    expect(apiMocks.removeRecord).toHaveBeenCalledWith('rec-1');
    expect(result.current.pantryRecords).toHaveLength(0);
  });
});
