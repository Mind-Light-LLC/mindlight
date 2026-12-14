import { describe, expect, it } from 'vitest';

import {
  evaluateFundClassification,
  type FundClassificationInput,
  type FundRow,
} from './fundClassification.ts';

const AS_OF = new Date('2026-09-07T00:00:00Z');

const fund = (over: Partial<FundRow> & { name: string }): FundRow => ({
  id: over.name.toLowerCase().replace(/\s/g, '-'),
  balance: 25_000,
  restriction_type: 'temporarily',
  net_asset_class: 'with_donor_restrictions',
  is_board_designated: false,
  expires_at: null,
  status: 'active',
  ...over,
});

const input = (funds: FundRow[] | null): FundClassificationInput => ({ funds, asOf: AS_OF });

const byId = (i: FundClassificationInput, id: string) => {
  const found = evaluateFundClassification(i).find((o) => o.id === id);
  if (!found) throw new Error(`no obligation ${id}`);
  return found;
};

const CLASSIFICATION = 'restricted-funds.net-asset-classification';
const EXPIRED = 'restricted-funds.expired-restrictions';

describe('net asset classification', () => {
  it('passes a donor-restricted fund that is not board designated', () => {
    expect(byId(input([fund({ name: 'Literacy Grant' })]), CLASSIFICATION).status).toBe('met');
  });

  /**
   * The error this rule exists for. A board can set money aside and a board can
   * un-set it, so a board designation is not a donor restriction under
   * ASC 958-205-45 no matter what the fund is called.
   */
  it('flags a board-designated fund reported as donor restricted', () => {
    const o = byId(
      input([fund({ name: 'Operating Reserve', is_board_designated: true })]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('high');
    expect(o.remedy?.action).toBe('reclassify-fund');
    expect(o.evidence.some((e) => e.value.includes('Operating Reserve'))).toBe(true);
  });

  it('passes a board designation already classified without donor restrictions', () => {
    const o = byId(
      input([
        fund({
          name: 'Operating Reserve',
          is_board_designated: true,
          net_asset_class: 'without_donor_restrictions',
        }),
      ]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('met');
  });

  it('ignores archived funds', () => {
    const o = byId(
      input([fund({ name: 'Old Reserve', is_board_designated: true, status: 'archived' })]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('unknown');
  });

  /**
   * The regression this rule shipped with, found by running it against live
   * production data: two funds, neither carrying a net_asset_class, and the
   * rule reported "met" because it only looked for the board-designated error.
   * An unclassified fund cannot be reported on Part X at all.
   */
  it('does not report met when funds carry no classification at all', () => {
    const o = byId(
      input([
        fund({ name: 'General Operating Fund', net_asset_class: null }),
        fund({ name: 'Youth Education (Restricted)', net_asset_class: null }),
      ]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('unknown');
    expect(o.finding).toContain('2 of your 2 funds');
    expect(o.evidence.some((e) => e.value.includes('Youth Education (Restricted)'))).toBe(true);
    expect(o.remedy?.action).toBe('reclassify-fund');
  });

  it('reports met only when every active fund is classified', () => {
    const o = byId(
      input([fund({ name: 'Literacy Grant', net_asset_class: 'with_donor_restrictions' })]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('met');
  });

  /** A real violation still outranks a merely unclassified sibling. */
  it('reports the board-designated error even when other funds are unclassified', () => {
    const o = byId(
      input([
        fund({ name: 'Operating Reserve', is_board_designated: true }),
        fund({ name: 'Unclassified Fund', net_asset_class: null }),
      ]),
      CLASSIFICATION,
    );
    expect(o.status).toBe('unmet');
  });

  it('reads an absent fund source as unknown', () => {
    expect(byId(input(null), CLASSIFICATION).status).toBe('unknown');
    expect(byId(input([]), CLASSIFICATION).status).toBe('unknown');
  });
});

describe('lapsed restrictions', () => {
  it('flags a balance still held past its restriction end date', () => {
    const o = byId(
      input([fund({ name: 'Summer Program 2025', expires_at: '2025-12-31', balance: 12_500 })]),
      EXPIRED,
    );
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('medium');
    expect(o.finding).toContain('$12,500');
    expect(o.remedy?.action).toBe('release-restriction');
  });

  it('passes a restriction that has not lapsed yet', () => {
    const o = byId(input([fund({ name: 'Fall Program', expires_at: '2027-06-30' })]), EXPIRED);
    expect(o.status).toBe('met');
  });

  /** A lapsed restriction with nothing left in it is already released. */
  it('does not flag a lapsed fund with a zero balance', () => {
    const o = byId(
      input([fund({ name: 'Spent Program', expires_at: '2025-01-01', balance: 0 })]),
      EXPIRED,
    );
    expect(o.status).toBe('met');
  });

  it('sums what is held across every lapsed fund', () => {
    const o = byId(
      input([
        fund({ name: 'A', expires_at: '2025-01-01', balance: 1_000 }),
        fund({ name: 'B', expires_at: '2025-06-01', balance: 2_500 }),
      ]),
      EXPIRED,
    );
    expect(o.finding).toContain('$3,500');
    expect(o.finding).toContain('2 funds');
  });

  it('says there is nothing to release when no fund carries an end date', () => {
    expect(byId(input([fund({ name: 'Perpetual' })]), EXPIRED).status).toBe('unknown');
  });
});

describe('evaluateFundClassification', () => {
  it('returns both obligations, each citing an authority', () => {
    const all = evaluateFundClassification(input([fund({ name: 'A' })]));
    expect(all.map((o) => o.id)).toEqual([CLASSIFICATION, EXPIRED]);
    for (const o of all) {
      expect(o.domain).toBe('restricted-funds');
      expect(o.authority.citation).toContain('958-205');
    }
  });
});
