import { describe, expect, it } from 'vitest';

import { buildPosture } from './useCompliancePosture';

const AS_OF = new Date('2026-09-07T00:00:00Z');

/**
 * One realistic organization, carrying the errors this engine exists to find,
 * evaluated end to end. This is the test that answers "is it actually looking
 * at a nonprofit's operations" rather than "do the rules compile".
 *
 * Riverside Youth Arts: calendar fiscal year, four directors of whom two are on
 * payroll, a board-designated reserve mis-filed as donor restricted, a summer
 * fund whose restriction lapsed with money still in it, and an award charged
 * for travel it does not cover.
 */
const nonprofit = { id: 'np-1', name: 'Riverside Youth Arts', fiscal_year_start_month: 1 };

const sources = {
  board: [
    { id: 'b1', name: 'Ana Reyes', role: 'Chair', is_active: true, email: 'ana@riverside.org' },
    {
      id: 'b2',
      name: 'Ben Okafor',
      role: 'Treasurer',
      is_active: true,
      email: 'ben@riverside.org',
    },
    { id: 'b3', name: 'Cyd Marsh', role: 'Director', is_active: true, email: 'cyd@riverside.org' },
    {
      id: 'b4',
      name: 'Dee Alvarez',
      role: 'Director',
      is_active: true,
      email: 'dee@riverside.org',
    },
  ],
  team: [
    { invite_email: 'ana@riverside.org', salary: 78_000 },
    { invite_email: 'ben@riverside.org', salary: 54_000 },
    { invite_email: 'staff@riverside.org', salary: 41_000 },
  ],
  funds: [
    {
      id: 'f1',
      name: 'Operating Reserve',
      balance: 60_000,
      is_board_designated: true,
      net_asset_class: 'with_donor_restrictions',
      status: 'active',
    },
    {
      id: 'f2',
      name: 'Summer Program 2025',
      balance: 8_400,
      expires_at: '2025-09-30',
      net_asset_class: 'with_donor_restrictions',
      status: 'active',
    },
  ],
  grants: [
    {
      id: 'g1',
      funder_name: 'Hale Foundation',
      grant_name: 'Youth Literacy 2026',
      amount_requested: 50_000,
      allowed_cost_categories: ['personnel', 'supplies'],
      project_period_start: '2026-01-01',
      project_period_end: '2026-12-31',
    },
  ],
  allocations: [
    {
      id: 'a1',
      grant_id: 'g1',
      allocated_amount: 18_000,
      cost_category: 'travel',
      time_window_start: '2026-02-01',
      time_window_end: '2026-04-30',
      status: 'approved',
      evidence: [{ receipt: 'r-1' }],
    },
  ],
};

const posture = buildPosture(nonprofit, sources, AS_OF);
const find = (id: string) => {
  const o = posture.obligations.find((x) => x.id === id);
  if (!o) throw new Error(`no obligation ${id}`);
  return o;
};

describe('buildPosture over a real organization', () => {
  it('evaluates every rule family in one pass', () => {
    const domains = new Set(posture.obligations.map((o) => o.domain));
    expect(domains).toEqual(new Set(['filing', 'governance', 'restricted-funds']));
    // 3 filing + 8 governance Part VI + 4 award spending + 2 net-asset class.
    expect(posture.obligations).toHaveLength(17);
  });

  it('derives the filing deadline from the organization own fiscal year', () => {
    expect(find('filing.annual-return').dueAt).toBe('2026-05-15');
  });

  it('finds the board-designated reserve filed as donor restricted', () => {
    const o = find('restricted-funds.net-asset-classification');
    expect(o.status).toBe('unmet');
    expect(o.evidence.some((e) => e.value.includes('Operating Reserve'))).toBe(true);
  });

  it('finds the lapsed summer restriction still holding money', () => {
    const o = find('restricted-funds.expired-restrictions');
    expect(o.status).toBe('unmet');
    expect(o.finding).toContain('$8,400');
  });

  it('finds the award charged for a category it does not cover', () => {
    const o = find('restricted-funds.cost-conformity');
    expect(o.status).toBe('unmet');
    expect(o.evidence.some((e) => e.value.includes('Youth Literacy 2026'))).toBe(true);
  });

  it('derives board independence from who is actually on payroll', () => {
    const o = find('governance.board-independence');
    expect(o.status).toBe('at_risk');
    expect(o.finding).toContain('2 of 4');
  });

  it('puts the broken obligations at the top of the list', () => {
    expect(posture.obligations[0].status).toBe('unmet');
  });

  it('reports coverage rather than inventing a score', () => {
    expect(posture.coverage.total).toBe(17);
    expect(posture.coverage.judged).toBeLessThan(17);
    expect(posture).not.toHaveProperty('score');
  });

  it('names the worst unmet severity as the headline', () => {
    expect(posture.headlineSeverity).toBe('high');
  });
});

describe('buildPosture when nothing is connected', () => {
  const empty = buildPosture(
    { id: 'np-2' },
    { board: null, team: null, funds: null, grants: null, allocations: null },
    AS_OF,
  );

  /**
   * The whole discipline in one assertion. An organization we know nothing
   * about must not read as compliant, and it must not read as failing either.
   */
  it('reads every rule as unknown, never as met and never as unmet', () => {
    expect(empty.counts.met).toBe(0);
    expect(empty.counts.unmet).toBe(0);
    expect(empty.counts.unknown).toBe(empty.obligations.length);
    expect(empty.coverage.judged).toBe(0);
    expect(empty.headlineSeverity).toBeNull();
  });

  it('still gives every unknown obligation somewhere to start', () => {
    for (const o of empty.obligations) {
      expect(o.remedy, `${o.id} has no remedy`).not.toBeNull();
    }
  });
});

/**
 * CMP-1 and CMP-3, the shape prod carries: a column that reads its default 1,
 * and an IRS record that says otherwise. The web must reach the verdict Phil
 * reaches on the Edge from the same BMF fields.
 */
describe('buildPosture over the IRS record prod carries', () => {
  const emptySources = {
    board: null,
    team: null,
    funds: null,
    grants: null,
    allocations: null,
    attestations: null,
  };
  const org = { id: 'np-3', fiscal_year_start_month: 1 };
  const annual = (irs: { ACCT_PD: string; FILING_REQ_CD: string; PF_FILING_REQ_CD: string }) => {
    const p = buildPosture(org, emptySources, new Date('2026-09-24T00:00:00Z'), irs);
    const o = p.obligations.find((x) => x.id === 'filing.annual-return');
    if (!o) throw new Error('no filing.annual-return');
    return o;
  };

  it('dates a September year end from the IRS record, not the January default', () => {
    const o = annual({ ACCT_PD: '09', FILING_REQ_CD: '01', PF_FILING_REQ_CD: '0' });
    expect(o.dueAt).toBe('2026-02-15');
    expect(o.evidence.some((e) => e.value === 'IRS record, accounting period 09')).toBe(true);
  });

  it('hands a church no annual return', () => {
    const o = annual({ ACCT_PD: '12', FILING_REQ_CD: '06', PF_FILING_REQ_CD: '0' });
    expect(o.status).toBe('not_applicable');
    expect(o.dueAt).toBeNull();
  });

  it('says the date rests on the workspace setting when there is no IRS record', () => {
    const p = buildPosture(org, emptySources, new Date('2026-09-24T00:00:00Z'), null);
    const o = p.obligations.find((x) => x.id === 'filing.annual-return');
    expect(o?.dueAt).toBe('2026-05-15');
    expect(o?.evidence.some((e) => e.source === 'settings')).toBe(true);
  });
});
