import { describe, expect, it } from 'vitest';
import { captureSources, readStates, scopedTransactions, sourceCodingIssues } from './sources';
import { dataset, loaded, setup } from './snapshotFixture.testData';

describe('report-workspace sources', () => {
  it('captures grant amount_awarded and scoped negative expense transactions cleanly', () => {
    const data = dataset();
    data.grant.amount_awarded = 45000;
    data.transactions[0].amount = -125.5;
    const loadResult = loaded(data);
    const issues: string[] = [];
    const states = readStates(loadResult, issues);

    expect(issues).toEqual([]);
    expect(scopedTransactions(data, setup()).map((r) => r.id)).toEqual(['t1', 't4']);

    const captured = captureSources(loadResult, setup(), states);
    const grantSource = captured.find((s) => s.id === 'grant:grant-1');
    expect(grantSource?.value).toMatchObject({
      id: 'grant-1',
      amount_awarded: 45000,
    });
    const txSource = captured.find((s) => s.id === 'transaction:t1');
    expect(txSource?.value).toMatchObject({
      id: 't1',
      amount: -125.5,
    });
    expect(sourceCodingIssues(data, setup())).toEqual([]);
  });

  it('defaults omitted amount_awarded to null in captured grant source', () => {
    const loadResult = loaded();
    const issues: string[] = [];
    const states = readStates(loadResult, issues);
    const captured = captureSources(loadResult, setup(), states);
    expect(captured.find((s) => s.id === 'grant:grant-1')?.value).toMatchObject({
      id: 'grant-1',
      amount_awarded: null,
    });
  });
});
