import { describe, it, expect } from 'vitest';
import { buildFinancialCompositionRollup } from './aggregateFinancialComposition';

describe('buildFinancialCompositionRollup', () => {
  it('rolls up donations by campaign and program', () => {
    const rollup = buildFinancialCompositionRollup({
      donations: [
        { amount: 100, status: 'completed', campaign: 'Spring', program_id: 'p1' },
        { amount: 50, status: 'completed', campaign: 'Spring', program_id: 'p2' },
        { amount: 25, status: 'completed', campaign: '', program_id: '' },
      ],
      grants: [],
      funds: [],
      programLabels: { p1: 'After school', p2: 'Seniors' },
    });

    expect(rollup.byCampaign.find((r) => r.key === 'Spring')?.amount).toBe(150);
    expect(rollup.byCampaign.find((r) => r.key === 'Unattributed campaign')?.amount).toBe(25);
    expect(rollup.byProgram.find((r) => r.key === 'p1')?.amount).toBe(100);
    expect(rollup.byProgram.find((r) => r.key === 'unassigned')?.amount).toBe(25);
  });

  it('classifies restriction via fund_id when funds exist', () => {
    const rollup = buildFinancialCompositionRollup({
      donations: [
        {
          amount: 200,
          status: 'completed',
          fund_id: 'fu1',
        },
        {
          amount: 75,
          status: 'completed',
          fund_id: 'ft1',
        },
      ],
      grants: [],
      funds: [
        { id: 'fu1', name: 'General', type: 'unrestricted', balance: 1000 },
        { id: 'ft1', name: 'Grant pool', type: 'temporarily', balance: 500 },
      ],
    });

    expect(rollup.donationRestriction.unrestricted).toBe(200);
    expect(rollup.donationRestriction.temporarilyRestricted).toBe(75);
    expect(rollup.donationRestriction.permanentlyRestricted).toBe(0);
    expect(rollup.donationRestriction.unknown).toBe(0);
  });

  it('aggregates grant totals from list rows', () => {
    const rollup = buildFinancialCompositionRollup({
      donations: [],
      grants: [
        { id: 'g1', status: 'awarded', amount_awarded: 4000, amount_requested: 4000 },
        {
          id: 'g2',
          status: 'pending',
          amount_awarded: 0,
          amount_requested: 900,
        },
      ],
      funds: [],
    });

    expect(rollup.grants.awarded).toBe(4000);
    expect(rollup.grants.pending).toBe(900);
    expect(rollup.grants.count).toBe(2);
  });

  it('reads awarded nonprofit_grants rows from amount_requested (the table has no amount_awarded)', () => {
    const rollup = buildFinancialCompositionRollup({
      donations: [],
      grants: [
        { id: 'g1', status: 'awarded', amount_requested: '40000' },
        { id: 'g2', status: 'awarded', amount_requested: 10000 },
        { id: 'g3', status: 'submitted', amount_requested: 200000 },
        { id: 'g4', status: 'drafting', amount_requested: 75000 },
      ],
      funds: [],
    });

    expect(rollup.grants.awarded).toBe(50000);
    expect(rollup.grants.pending).toBe(200000);
    expect(rollup.grants.requested).toBe(325000);
    expect(rollup.grants.count).toBe(4);
  });

  it('skips non-completed donations', () => {
    const rollup = buildFinancialCompositionRollup({
      donations: [
        { amount: 999, status: 'pending' },
        { amount: 10, status: 'completed' },
      ],
      grants: [],
      funds: [],
    });

    expect(rollup.byCampaign[0]?.amount).toBe(10);
  });
});
