import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  query: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: apiMocks,
}));

import { costAllocationBasesApi } from './costAllocationBases';

describe('costAllocationBasesApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.query.mockResolvedValue({ data: [], error: null });
    apiMocks.create.mockResolvedValue({ data: { id: 'cab-1' }, error: null });
    apiMocks.update.mockResolvedValue({ data: { id: 'cab-1' }, error: null });
  });

  it('lists non-deleted cost allocation bases ordered by effective_from desc', async () => {
    await costAllocationBasesApi.listCostAllocationBases('org-1');
    expect(apiMocks.query).toHaveBeenCalledWith('cost_allocation_bases', expect.any(Function));
  });

  it('creates a cost allocation basis with tenant_id defaulting to nonprofit_id', async () => {
    await costAllocationBasesApi.createCostAllocationBasis({
      nonprofit_id: 'org-1',
      name: 'Facility Square Footage',
      basis_type: 'square_footage',
      program_pct: 80,
      management_pct: 15,
      fundraising_pct: 5,
      effective_from: '2026-01-01',
    });

    expect(apiMocks.create).toHaveBeenCalledWith(
      'cost_allocation_bases',
      expect.objectContaining({
        nonprofit_id: 'org-1',
        tenant_id: 'org-1',
        name: 'Facility Square Footage',
        program_pct: 80,
        management_pct: 15,
        fundraising_pct: 5,
      }),
    );
  });

  it('updates an existing cost allocation basis in place', async () => {
    await costAllocationBasesApi.updateCostAllocationBasis('cab-1', {
      name: 'Updated Facility Split',
      program_pct: 85,
      management_pct: 10,
      fundraising_pct: 5,
    });

    expect(apiMocks.update).toHaveBeenCalledWith(
      'cost_allocation_bases',
      'cab-1',
      expect.objectContaining({
        name: 'Updated Facility Split',
        program_pct: 85,
        management_pct: 10,
        fundraising_pct: 5,
        updated_at: expect.any(String),
      }),
    );
  });

  it('soft-deletes a cost allocation basis by stamping deleted_at', async () => {
    await costAllocationBasesApi.softDeleteCostAllocationBasis('cab-1');
    expect(apiMocks.update).toHaveBeenCalledWith(
      'cost_allocation_bases',
      'cab-1',
      expect.objectContaining({
        deleted_at: expect.any(String),
        updated_at: expect.any(String),
      }),
    );
  });
});
