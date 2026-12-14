import { describe, expect, it } from 'vitest';
import { buildGrantReportSnapshot } from './buildGrantReportSnapshot';
import { artifactId, brand, dataset, loaded, setup } from './snapshotFixture.testData';

function build(data = dataset()) {
  return buildGrantReportSnapshot({ artifactId, brand, loaded: loaded(data), setup: setup() });
}
function spending(result: ReturnType<typeof build>) {
  return result.doc?.attrs.reporting.metrics.find(
    (metric) => metric.id === 'grant:period-spending',
  );
}

describe('source coding gaps', () => {
  it.each([null, '', 'unconfirmed-program'])(
    'suppresses an empty spending total when an approved allocation program is %s',
    (programId) => {
      const data = dataset();
      data.transactions = [];
      data.allocations[0].program_id = programId;
      const result = build(data);
      expect(result.doc).not.toBeNull();
      expect(spending(result)?.value).toBeNull();
      expect(spending(result)?.state).not.toBe('complete');
      expect(result.issues.join(' ')).toMatch(/program.*coding|coding.*program/i);
      expect(
        result.doc?.attrs.reporting.sources.find((source) => source.id === 'allocation:a1')?.value,
      ).toMatchObject({ program_id: programId });
    },
  );

  it('suppresses an empty spending total when the approved program record is unavailable', () => {
    const data = dataset();
    data.transactions = [];
    data.programs = [];
    const result = build(data);
    expect(result.doc).not.toBeNull();
    expect(spending(result)?.value).toBeNull();
    expect(result.issues.join(' ')).toMatch(/program.*coding|coding.*program/i);
  });

  it.each([null, 'unknown', 'reimbursement'])(
    'keeps an incomplete draft and its source row for unsupported transaction type %s',
    (transactionType) => {
      const data = dataset();
      data.transactions[0].transaction_type = transactionType;
      const result = build(data);
      expect(result.doc).not.toBeNull();
      expect(spending(result)?.value).toBeNull();
      expect(result.issues.join(' ')).toMatch(/transaction type.*coding|coding.*transaction type/i);
      expect(
        result.doc?.attrs.reporting.sources.find((source) => source.id === 'transaction:t1')?.value,
      ).toMatchObject({ transaction_type: transactionType });
    },
  );

  it.each(['income', 'donation', 'grant_received', 'deposit', 'transfer_in', 'refund_received'])(
    'preserves the existing known inflow classification for %s',
    (transactionType) => {
      const data = dataset();
      data.transactions[0].transaction_type = transactionType;
      const result = build(data);
      expect(spending(result)).toMatchObject({ value: 0, state: 'complete' });
      expect(
        result.doc?.attrs.reporting.sources.some((source) => source.id === 'transaction:t1'),
      ).toBe(false);
    },
  );

  it('does not let another grant or a record outside the period create a source-coding blocker', () => {
    const data = dataset();
    data.transactions[1].transaction_type = null;
    data.transactions[2].transaction_type = 'unknown';
    data.allocations.push({
      ...data.allocations[0],
      id: 'future-allocation',
      program_id: null,
      allocated_amount: 1,
      time_window_start: '2026-04-01',
    });
    const result = build(data);
    expect(spending(result)).toMatchObject({ value: 10.25, state: 'complete' });
    expect(result.issues.join(' ')).not.toMatch(/source coding/i);
  });
});
