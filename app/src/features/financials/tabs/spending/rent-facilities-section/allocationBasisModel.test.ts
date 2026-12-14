import { describe, expect, it } from 'vitest';
import {
  emptyAllocationBasisDraft,
  parseSplit,
  splitSumsTo100,
  validateAllocationBasisDraft,
} from './allocationBasisModel';

describe('allocationBasisModel', () => {
  it('defaults to a 100% split', () => {
    const draft = emptyAllocationBasisDraft(new Date('2026-08-06T12:00:00Z'));
    const split = parseSplit(draft);
    expect(split).toEqual({ program_pct: 70, management_pct: 20, fundraising_pct: 10 });
    expect(splitSumsTo100(split!)).toBe(true);
    expect(draft.effective_from).toBe('2026-08-06');
  });

  it('rejects splits that do not total 100', () => {
    const draft = emptyAllocationBasisDraft();
    draft.name = 'Occupancy';
    draft.program_pct = '50';
    draft.management_pct = '20';
    draft.fundraising_pct = '20';
    expect(validateAllocationBasisDraft(draft)).toMatch(/total 100%/i);
  });

  it('accepts a named 100% recipe', () => {
    const draft = emptyAllocationBasisDraft();
    draft.name = 'HQ sq ft';
    draft.basis_type = 'square_footage';
    expect(validateAllocationBasisDraft(draft)).toBeNull();
  });
});
