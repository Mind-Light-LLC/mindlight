import api from '@api/client';

type BasesQuery = {
  select: (columns: string) => BasesQuery;
  eq: (column: string, value: unknown) => BasesQuery;
  is: (column: string, value: null) => BasesQuery;
  order: (column: string, options: { ascending: boolean }) => BasesQuery;
};

export type CostAllocationBasisType =
  'square_footage' | 'fte' | 'direct_labor_cost' | 'headcount' | 'usage' | 'direct_cost' | 'manual';

export type CostAllocationBasisInsert = {
  nonprofit_id: string;
  tenant_id?: string;
  name: string;
  basis_type: CostAllocationBasisType;
  program_pct: number;
  management_pct: number;
  fundraising_pct: number;
  effective_from: string;
  effective_to?: string | null;
  note?: string | null;
};

export type CostAllocationBasisUpdate = Partial<
  Omit<CostAllocationBasisInsert, 'nonprofit_id' | 'tenant_id'>
>;

/**
 * Wave D1 write surface for cost_allocation_bases (sq ft / FTE / % recipes).
 */
export const costAllocationBasesApi = {
  listCostAllocationBases: (nonprofitId: string) =>
    api.query('cost_allocation_bases', (q: BasesQuery) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('effective_from', { ascending: false }),
    ),

  createCostAllocationBasis: (row: CostAllocationBasisInsert) =>
    api.create('cost_allocation_bases', {
      ...row,
      tenant_id: row.tenant_id || row.nonprofit_id,
      updated_at: new Date().toISOString(),
    }),

  updateCostAllocationBasis: (id: string, updates: CostAllocationBasisUpdate) =>
    api.update('cost_allocation_bases', id, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  softDeleteCostAllocationBasis: (id: string) =>
    api.update('cost_allocation_bases', id, {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
};
