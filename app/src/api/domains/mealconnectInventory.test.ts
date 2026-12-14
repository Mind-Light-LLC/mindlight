import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  inferSb1383Category,
  listMealConnectInventory,
  parseMealConnectDonorSite,
  processMealConnectPickup,
} from './mealconnectInventory';

const mocks = vi.hoisted(() => ({
  inventoryRows: [] as Array<Record<string, unknown>>,
  inventoryError: null as { message: string } | null,
  orgRows: [] as Array<Record<string, unknown>>,
  orgError: null as { message: string } | null,
  createRecord: vi.fn(),
}));

vi.mock('../client', () => ({
  api: {
    supabase: {
      from: (table: string) => {
        const builder = {
          select: () => builder,
          eq: () => builder,
          is: () => builder,
          order: () => builder,
          limit: () =>
            table === 'contributed_inventory'
              ? Promise.resolve({ data: mocks.inventoryRows, error: mocks.inventoryError })
              : Promise.resolve({ data: mocks.orgRows, error: mocks.orgError }),
        };
        return builder;
      },
    },
  },
}));

vi.mock('./programSurfaceRecords', () => ({
  createRecord: (...args: unknown[]) => mocks.createRecord(...args),
}));

describe('mealconnectInventory API', () => {
  beforeEach(() => {
    mocks.inventoryRows = [];
    mocks.inventoryError = null;
    mocks.orgRows = [];
    mocks.orgError = null;
    mocks.createRecord.mockReset();
  });

  it('parses donor site tokens and infers SB 1383 categories cleanly', () => {
    expect(
      parseMealConnectDonorSite('browser_sync:mealconnect:job-1|site:Trader Joes Pasadena'),
    ).toBe('Trader Joes Pasadena');
    expect(parseMealConnectDonorSite('browser_sync:mealconnect:job-1')).toBeNull();
    expect(inferSb1383Category('Fresh Produce')).toBe('produce_lb');
    expect(inferSb1383Category('Dairy & Eggs')).toBe('dairy_lb');
    expect(inferSb1383Category('Frozen Poultry')).toBe('protein_lb');
    expect(inferSb1383Category('Bakery Bread')).toBe('grains_lb');
    expect(inferSb1383Category('Prepared Deli Meals')).toBe('prepared_lb');
    expect(inferSb1383Category('Paper Goods Non-Food')).toBe('non_food_lb');
    expect(inferSb1383Category('Assorted Box')).toBe('other_lb');
  });

  it('lists MealConnect pickups and counts distinct donor sites from inventory + crm_contacts', async () => {
    mocks.inventoryRows = [
      {
        id: 'inv-1',
        external_id: 'MC-101',
        as_of_date: '2026-12-07',
        category: 'Produce',
        quantity: 480,
        unit_of_measure: 'pounds',
        total_value: 912,
        valuation_basis: 'browser_sync:mealconnect:job-1|site:Trader Joes Pasadena',
        source_system: 'mealconnect',
        updated_at: '2026-12-07T15:00:00Z',
        deleted_at: null,
      },
      {
        id: 'inv-nonfood-gift',
        external_id: 'GIFT-9',
        as_of_date: '2026-12-06',
        category: 'Office Furniture',
        quantity: 2,
        unit_of_measure: 'items',
        total_value: 400,
        valuation_basis: 'manual_appraisal',
        source_system: 'manual_inkind',
        updated_at: '2026-12-06T15:00:00Z',
        deleted_at: null,
      },
    ];
    mocks.orgRows = [
      {
        id: 'org-tj',
        org_name: 'Trader Joes Pasadena',
        address_city: 'Pasadena',
        address_state: 'CA',
        updated_at: '2026-12-07T15:00:00Z',
      },
      {
        id: 'org-wf',
        org_name: 'Whole Foods Berkeley',
        address_city: 'Berkeley',
        address_state: 'CA',
        updated_at: '2026-12-07T15:00:00Z',
      },
    ];

    const res = await listMealConnectInventory('np-1');
    expect(res.error).toBeNull();
    expect(res.pickups).toHaveLength(1);
    expect(res.pickups[0]).toMatchObject({
      id: 'inv-1',
      externalId: 'MC-101',
      donorSite: 'Trader Joes Pasadena',
      quantityLb: 480,
      unitOfMeasure: 'lb',
      totalValue: 912,
    });
    expect(res.donorSitesCount).toBe(2);
  });

  it('writes both recovery stop scale sheet record and shared pantry inbound record when processing', async () => {
    mocks.createRecord
      .mockResolvedValueOnce({
        data: { id: 'stop-1', module_type: 'field_sites', data: {} },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { id: 'pantry-1', module_type: 'inventory_catalog', data: {} },
        error: null,
      });

    const out = await processMealConnectPickup({
      nonprofitId: 'np-1',
      programId: 'prog-rec',
      pickup: {
        id: 'inv-2',
        externalId: 'MC-102',
        asOfDate: '2026-12-08',
        category: 'Dairy',
        donorSite: 'Whole Foods Berkeley',
        quantityLb: 260,
        unitOfMeasure: 'lb',
        totalValue: 520,
        sourceSystem: 'mealconnect',
        updatedAt: '2026-12-08T12:00:00Z',
      },
      receivedLb: 255,
      sb1383Category: 'dairy_lb',
      notes: 'Checked temp at dock',
    });

    expect(out.error).toBeNull();
    expect(mocks.createRecord).toHaveBeenCalledTimes(2);

    const stopCall = mocks.createRecord.mock.calls[0][0] as Record<string, unknown>;
    expect(stopCall.module_type).toBe('field_sites');
    expect(stopCall.data).toMatchObject({
      kind: 'recovery_stop',
      site_name: 'Whole Foods Berkeley',
      status: 'Processed · 255 lb',
      mealconnect_inventory_id: 'inv-2',
      produce_lb: 0,
      dairy_lb: 255,
      total_lb: 255,
    });

    const pantryCall = mocks.createRecord.mock.calls[1][0] as Record<string, unknown>;
    expect(pantryCall.module_type).toBe('inventory_catalog');
    expect(pantryCall.data).toMatchObject({
      name: 'Dairy (Whole Foods Berkeley)',
      quantity: 255,
      unit: 'lb',
      direction: 'inbound',
      category: 'dairy',
      confirmed: true,
      needs_confirmation: false,
      source: 'mealconnect',
      mealconnect_inventory_id: 'inv-2',
    });
  });
});
