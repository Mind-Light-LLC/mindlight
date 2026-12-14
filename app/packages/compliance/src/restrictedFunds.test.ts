import { describe, expect, it } from 'vitest';

import {
  evaluateRestrictedFunds,
  type AllocationRow,
  type GrantRow,
  type RestrictedFundsInput,
} from './restrictedFunds.ts';

const AS_OF = new Date('2026-09-07T00:00:00Z');

const grant = (over: Partial<GrantRow> = {}): GrantRow => ({
  id: 'g1',
  funder_name: 'Hale Foundation',
  grant_name: 'Youth Literacy 2026',
  amount_requested: 50_000,
  allowed_cost_categories: ['personnel', 'supplies'],
  project_period_start: '2026-01-01',
  project_period_end: '2026-12-31',
  ...over,
});

const alloc = (over: Partial<AllocationRow> = {}): AllocationRow => ({
  id: 'a1',
  grant_id: 'g1',
  allocated_amount: 10_000,
  cost_category: 'personnel',
  cost_categories: null,
  time_window_start: '2026-02-01',
  time_window_end: '2026-03-31',
  status: 'approved',
  evidence: [{ receipt: 'r1' }],
  restriction_basis: 'grant agreement',
  ...over,
});

const input = (over: Partial<RestrictedFundsInput> = {}): RestrictedFundsInput => ({
  grants: [grant()],
  allocations: [alloc()],
  asOf: AS_OF,
  ...over,
});

const byId = (i: RestrictedFundsInput, id: string) => {
  const found = evaluateRestrictedFunds(i).find((o) => o.id === id);
  if (!found) throw new Error(`no obligation ${id}`);
  return found;
};

describe('cost category conformity', () => {
  it('passes an allocation charging an allowed category', () => {
    expect(byId(input(), 'restricted-funds.cost-conformity').status).toBe('met');
  });

  it('flags an allocation charging a category the agreement does not list', () => {
    const o = byId(
      input({ allocations: [alloc({ cost_category: 'travel' })] }),
      'restricted-funds.cost-conformity',
    );
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('high');
    expect(o.evidence.some((e) => e.value.includes('Youth Literacy 2026'))).toBe(true);
  });

  it('checks every category on a multi-category allocation', () => {
    const o = byId(
      input({ allocations: [alloc({ cost_categories: ['supplies', 'travel'] })] }),
      'restricted-funds.cost-conformity',
    );
    expect(o.status).toBe('unmet');
  });

  /**
   * A draft is someone mid-way through their work. Reporting it as a violation
   * makes the surface loudest exactly when the product is being used correctly.
   */
  it('ignores proposed and rejected allocations', () => {
    for (const status of ['proposed', 'rejected']) {
      const o = byId(
        input({ allocations: [alloc({ cost_category: 'travel', status })] }),
        'restricted-funds.cost-conformity',
      );
      expect(o.status, status).toBe('unknown');
    }
  });

  it('judges approved, active and closed allocations alike', () => {
    for (const status of ['approved', 'active', 'closed']) {
      const o = byId(
        input({ allocations: [alloc({ cost_category: 'travel', status })] }),
        'restricted-funds.cost-conformity',
      );
      expect(o.status, status).toBe('unmet');
    }
  });

  it('skips awards that list no allowed categories rather than inventing a rule', () => {
    const o = byId(
      input({ grants: [grant({ allowed_cost_categories: null })] }),
      'restricted-funds.cost-conformity',
    );
    expect(o.status).toBe('unknown');
  });

  it('reads a missing data source as unknown, never as a pass', () => {
    expect(byId(input({ allocations: null }), 'restricted-funds.cost-conformity').status).toBe(
      'unknown',
    );
    expect(byId(input({ grants: null }), 'restricted-funds.cost-conformity').status).toBe(
      'unknown',
    );
  });
});

describe('project period conformity', () => {
  it('passes spending inside the project period', () => {
    expect(byId(input(), 'restricted-funds.period-conformity').status).toBe('met');
  });

  it('flags spending that starts before the award does', () => {
    const o = byId(
      input({ allocations: [alloc({ time_window_start: '2025-11-01' })] }),
      'restricted-funds.period-conformity',
    );
    expect(o.status).toBe('unmet');
  });

  it('flags spending that runs past the award end', () => {
    const o = byId(
      input({ allocations: [alloc({ time_window_end: '2027-02-01' })] }),
      'restricted-funds.period-conformity',
    );
    expect(o.status).toBe('unmet');
  });

  it('does not flag an allocation with no dates on it', () => {
    const o = byId(
      input({ allocations: [alloc({ time_window_start: null, time_window_end: null })] }),
      'restricted-funds.period-conformity',
    );
    expect(o.status).toBe('met');
  });
});

describe('substantiation', () => {
  it('passes an allocation with evidence attached', () => {
    expect(byId(input(), 'restricted-funds.substantiation').status).toBe('met');
  });

  /** [] and {} are the database defaults, so neither can count as support. */
  it('flags the empty database defaults as unsupported', () => {
    for (const evidence of [[], {}, null]) {
      const o = byId(
        input({ allocations: [alloc({ evidence })] }),
        'restricted-funds.substantiation',
      );
      expect(o.status, JSON.stringify(evidence)).toBe('unmet');
    }
  });
});

describe('award capacity', () => {
  it('passes when allocations stay inside the award', () => {
    expect(byId(input(), 'restricted-funds.award-capacity').status).toBe('met');
  });

  it('flags an award with more allocated against it than it granted', () => {
    const o = byId(
      input({
        allocations: [
          alloc({ id: 'a1', allocated_amount: 30_000 }),
          alloc({ id: 'a2', allocated_amount: 25_000 }),
        ],
      }),
      'restricted-funds.award-capacity',
    );
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('high');
  });

  it('sums only committed allocations toward the ceiling', () => {
    const o = byId(
      input({
        allocations: [
          alloc({ id: 'a1', allocated_amount: 30_000 }),
          alloc({ id: 'a2', allocated_amount: 25_000, status: 'proposed' }),
        ],
      }),
      'restricted-funds.award-capacity',
    );
    expect(o.status).toBe('met');
  });

  it('skips awards with no amount on file', () => {
    const o = byId(
      input({ grants: [grant({ amount_requested: null })] }),
      'restricted-funds.award-capacity',
    );
    expect(o.status).toBe('unknown');
  });
});

describe('evaluateRestrictedFunds', () => {
  it('returns four award obligations, each citing an authority', () => {
    const all = evaluateRestrictedFunds(input());
    expect(all).toHaveLength(4);
    expect(new Set(all.map((o) => o.id)).size).toBe(4);
    for (const o of all) {
      expect(o.domain).toBe('restricted-funds');
      expect(o.authority.citation.length).toBeGreaterThan(0);
    }
  });

  it('names each offending award once however many allocations break the rule', () => {
    const o = byId(
      input({
        allocations: [
          alloc({ id: 'a1', cost_category: 'travel' }),
          alloc({ id: 'a2', cost_category: 'equipment' }),
        ],
      }),
      'restricted-funds.cost-conformity',
    );
    expect(o.finding).toContain('1 award');
  });
});
