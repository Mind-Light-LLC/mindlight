import type { CostAllocationBasisType } from '@api/domains/costAllocationBases';

export type AllocationBasisOption = {
  id: CostAllocationBasisType;
  label: string;
  short: string;
};

export interface AllocationBasisRow {
  id: string;
  name: string;
  basis_type: CostAllocationBasisType | string;
  program_pct: number;
  management_pct: number;
  fundraising_pct: number;
  effective_from: string;
  note?: string | null;
}

/** Closed vocabulary shared with cost_allocation_bases.basis_type CHECK. */
export const ALLOCATION_BASIS_OPTIONS: AllocationBasisOption[] = [
  { id: 'square_footage', label: 'Square footage', short: 'Sq ft' },
  { id: 'fte', label: 'FTE', short: 'FTE' },
  { id: 'manual', label: 'Percent (manual)', short: '%' },
  { id: 'headcount', label: 'Headcount', short: 'Heads' },
  { id: 'direct_labor_cost', label: 'Direct labor cost', short: 'Labor' },
  { id: 'usage', label: 'Usage', short: 'Usage' },
  { id: 'direct_cost', label: 'Direct cost', short: 'Direct' },
];

export type FunctionalSplit = {
  program_pct: number;
  management_pct: number;
  fundraising_pct: number;
};

export type AllocationBasisDraft = {
  name: string;
  basis_type: CostAllocationBasisType;
  program_pct: string;
  management_pct: string;
  fundraising_pct: string;
  effective_from: string;
  note: string;
};

/** Saved payload after string pct fields are parsed to numbers. */
export type AllocationBasisSavePayload = {
  name: string;
  basis_type: CostAllocationBasisType;
  program_pct: number;
  management_pct: number;
  fundraising_pct: number;
  effective_from: string;
  note: string;
};

export function emptyAllocationBasisDraft(today = new Date()): AllocationBasisDraft {
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return {
    name: '',
    basis_type: 'square_footage',
    program_pct: '70',
    management_pct: '20',
    fundraising_pct: '10',
    effective_from: `${yyyy}-${mm}-${dd}`,
    note: '',
  };
}

export function draftFromAllocationBasis(basis: AllocationBasisRow): AllocationBasisDraft {
  const validType = ALLOCATION_BASIS_OPTIONS.some((o) => o.id === basis.basis_type)
    ? (basis.basis_type as CostAllocationBasisType)
    : 'square_footage';
  return {
    name: basis.name || '',
    basis_type: validType,
    program_pct: String(Number(basis.program_pct ?? 0)),
    management_pct: String(Number(basis.management_pct ?? 0)),
    fundraising_pct: String(Number(basis.fundraising_pct ?? 0)),
    effective_from: (basis.effective_from || '').slice(0, 10),
    note: basis.note ?? '',
  };
}

export function parseSplit(draft: AllocationBasisDraft): FunctionalSplit | null {
  const program_pct = Number(draft.program_pct);
  const management_pct = Number(draft.management_pct);
  const fundraising_pct = Number(draft.fundraising_pct);
  if (![program_pct, management_pct, fundraising_pct].every((n) => Number.isFinite(n))) {
    return null;
  }
  return { program_pct, management_pct, fundraising_pct };
}

/** DB CHECK: round(program + management + fundraising, 2) = 100.00 */
export function splitSumsTo100(split: FunctionalSplit): boolean {
  const total =
    Math.round((split.program_pct + split.management_pct + split.fundraising_pct) * 100) / 100;
  return total === 100;
}

export function validateAllocationBasisDraft(draft: AllocationBasisDraft): string | null {
  if (draft.name.trim().length < 2) return 'Name this allocation basis.';
  if (!draft.effective_from) return 'Pick an effective-from date.';
  const split = parseSplit(draft);
  if (!split) return 'Enter numeric program, management, and fundraising percentages.';
  if (!splitSumsTo100(split)) return 'Program + management + fundraising must total 100%.';
  return null;
}

export function basisLabel(id: string | null | undefined): string {
  if (!id) return 'No basis';
  return ALLOCATION_BASIS_OPTIONS.find((o) => o.id === id)?.label || id;
}
