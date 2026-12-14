import { describe, expect, it } from 'vitest';
import {
  type GrantAllocation,
  checkOverAllocation,
  isAllocationStatus,
  summarizeAllocations,
  validateProposedAllocation,
} from './grantAllocations.types';

function allocation(overrides: Partial<GrantAllocation> = {}): GrantAllocation {
  return {
    id: 'alloc-1',
    nonprofit_id: 'np-1',
    grant_id: 'grant-1',
    program_id: 'prog-1',
    site_id: null,
    service_ref: null,
    allocated_amount: 1000,
    time_window_start: null,
    time_window_end: null,
    cost_category: null,
    cost_categories: null,
    restriction_basis: null,
    currency: 'USD',
    currency_evidence: null,
    status: 'approved',
    approved_by: 'user-1',
    approved_at: '2026-09-02T00:00:00.000Z',
    evidence: {},
    provenance: {},
    created_by: 'user-1',
    created_at: '2026-09-01T00:00:00.000Z',
    updated_at: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

const base = {
  nonprofit_id: 'np-1',
  grant_id: 'grant-1',
  program_id: 'prog-1',
  allocated_amount: 250,
};

describe('validateProposedAllocation', () => {
  it('accepts a well-formed allocation', () => {
    expect(validateProposedAllocation(base)).toBeNull();
  });

  it('refuses a missing program, because that link is what makes spend traceable', () => {
    expect(validateProposedAllocation({ ...base, program_id: '  ' })).toMatch(/needs a program/i);
  });

  it('refuses a zero or negative amount', () => {
    expect(validateProposedAllocation({ ...base, allocated_amount: 0 })).toBeTruthy();
    expect(validateProposedAllocation({ ...base, allocated_amount: -5 })).toBeTruthy();
  });

  it('refuses a non-finite amount rather than writing NaN into a cited row', () => {
    expect(validateProposedAllocation({ ...base, allocated_amount: Number.NaN })).toBeTruthy();
  });

  it('refuses a period that ends before it starts', () => {
    expect(
      validateProposedAllocation({
        ...base,
        time_window_start: '2026-06-01',
        time_window_end: '2026-01-01',
      }),
    ).toMatch(/ends before it starts/i);
  });

  it('allows an open-ended period', () => {
    expect(validateProposedAllocation({ ...base, time_window_start: '2026-01-01' })).toBeNull();
  });
});

describe('checkOverAllocation', () => {
  it('reports the award as unknown rather than inventing a ceiling', () => {
    expect(checkOverAllocation(null, 0, 500)).toEqual({
      ok: true,
      message: '',
      unknownAward: true,
      remaining: null,
    });
  });

  it('permits an allocation that fits and reports what is left', () => {
    const result = checkOverAllocation(250_000, 174_200, 50_000);
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(25_800);
  });

  it('refuses an allocation that exceeds the remaining award', () => {
    const result = checkOverAllocation(250_000, 240_000, 20_000);
    expect(result.ok).toBe(false);
    expect(result.remaining).toBe(10_000);
    expect(result.message).toContain('$10,000');
  });

  it('permits an allocation that exactly consumes the remainder', () => {
    const result = checkOverAllocation(250_000, 240_000, 10_000);
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(0);
  });
});

describe('summarizeAllocations', () => {
  it('keeps proposed funding out of the committed total', () => {
    const totals = summarizeAllocations([
      allocation({ id: 'a', status: 'approved', allocated_amount: 100_000 }),
      allocation({ id: 'b', status: 'proposed', allocated_amount: 50_000 }),
    ]);
    expect(totals.approved).toBe(100_000);
    expect(totals.proposed).toBe(50_000);
    expect(totals.approvedCount).toBe(1);
    expect(totals.proposedCount).toBe(1);
  });

  it('excludes retired allocations from both totals', () => {
    const totals = summarizeAllocations([
      allocation({ id: 'a', status: 'approved', allocated_amount: 100_000 }),
      allocation({ id: 'b', status: 'retired', allocated_amount: 999_999 }),
    ]);
    expect(totals.approved).toBe(100_000);
    expect(totals.proposed).toBe(0);
  });

  it('treats a non-numeric amount as zero instead of propagating NaN', () => {
    const totals = summarizeAllocations([
      allocation({ status: 'approved', allocated_amount: Number.NaN }),
    ]);
    expect(totals.approved).toBe(0);
  });

  it('returns zeroes for an empty table, which is the live state today', () => {
    expect(summarizeAllocations([])).toEqual({
      approved: 0,
      proposed: 0,
      approvedCount: 0,
      proposedCount: 0,
    });
  });
});

describe('isAllocationStatus', () => {
  it('accepts the three lifecycle values', () => {
    expect(isAllocationStatus('proposed')).toBe(true);
    expect(isAllocationStatus('approved')).toBe(true);
    expect(isAllocationStatus('retired')).toBe(true);
  });

  it('rejects anything else, since the table has no CHECK constraint to lean on', () => {
    expect(isAllocationStatus('committed')).toBe(false);
    expect(isAllocationStatus(null)).toBe(false);
    expect(isAllocationStatus(7)).toBe(false);
  });
});
