import { describe, expect, it } from 'vitest';
import { inputIssues, moneyIssues } from './validation';
import { scopedTransactions } from './sources';
import { artifactId, brand, dataset, loaded, setup } from './snapshotFixture.testData';

describe('report-workspace validation', () => {
  it('accepts negative ledger expense amounts in cents while rejecting negative allocations', () => {
    const data = dataset();
    data.transactions[0].amount = -50.25;
    expect(moneyIssues(data, scopedTransactions(data, setup()), 'EUR')).toEqual([]);

    const badSubcent = dataset();
    badSubcent.transactions[0].amount = -0.001;
    expect(moneyIssues(badSubcent, scopedTransactions(badSubcent, setup()), 'EUR')[0]).toMatch(
      /safely in cents/,
    );

    const badAlloc = dataset();
    badAlloc.allocations[0].allocated_amount = -10;
    expect(moneyIssues(badAlloc, scopedTransactions(badAlloc, setup()), 'EUR')[0]).toMatch(
      /safely in cents/,
    );
  });

  it('validates snapshot request scope and currency setup cleanly', () => {
    expect(
      inputIssues({
        artifactId,
        brand: structuredClone(brand),
        loaded: loaded(),
        setup: setup(),
      }),
    ).toEqual([]);
  });
});
