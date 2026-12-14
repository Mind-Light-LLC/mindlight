import { describe, expect, it } from 'vitest';
import { validateSavedReport } from '@features/artifacts';
import { loadGrantReportSnapshotBuilder } from '@features/funder-report';
import { buildGrantReportSnapshot } from './buildGrantReportSnapshot';
import { artifactId, brand, dataset, loaded, observedAt, setup } from './snapshotFixture.testData';

function request() {
  return { artifactId, brand: structuredClone(brand), loaded: loaded(), setup: setup() };
}
function metric(id: string, input = request()) {
  return buildGrantReportSnapshot(input).doc?.attrs.reporting.metrics.find(
    (item) => item.id === id,
  );
}
describe('grant report snapshot', () => {
  it('loads the synchronous draft builder through the public feature entrypoint', async () => {
    const build = await loadGrantReportSnapshotBuilder();
    const input = request();
    expect(build(input)).toEqual(buildGrantReportSnapshot(input));
    expect(build(input).doc).not.toBeNull();
  });
  it('keeps one awarded grant, reporting-period spending, and all approved commitments distinct', () => {
    const input = request();
    const original = structuredClone(input);
    const result = buildGrantReportSnapshot(input);
    expect(result.doc).not.toBeNull();
    expect(metric('grant:period-spending', input)).toMatchObject({
      value: 10.25,
      currency: 'EUR',
      state: 'complete',
    });
    expect(metric('grant:commitments', input)).toMatchObject({
      value: 100.5,
      label: 'All approved program commitments',
    });
    expect(metric('grant:awarded', input)).toMatchObject({ value: null, state: 'missing' });
    expect(metric('grant:remaining', input)).toMatchObject({ value: null, state: 'missing' });
    expect(result.doc?.attrs.reporting.scope).toMatchObject({
      grantId: 'grant-1',
      programIds: ['p1'],
      bounds: 'inclusive',
    });
    expect(result.doc?.attrs.reporting.review).toEqual({
      status: 'draft',
      reviewerId: null,
      reviewedRevision: null,
      reviewedAt: null,
      reviewedArtifactId: null,
      reviewedCheckpointId: null,
    });
    expect(input).toEqual(original);
    const checked = validateSavedReport({
      artifactId,
      nonprofitId: 'org-1',
      checkpointId: 'checkpoint-1',
      version: 1,
      savedAt: observedAt,
      actorId: 'actor-1',
      doc: result.doc,
    });
    expect(checked.issues).toEqual([]);
    expect(checked.value).not.toBeNull();
  });

  it('preserves outcome decimals, measurement dates, and actual versus target roles', () => {
    expect(metric('outcome:o1:actual')).toMatchObject({
      value: 2.75,
      role: 'actual',
      currency: null,
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
      unit: 'hours',
    });
    expect(metric('outcome:o1:target')).toMatchObject({ value: 3.5, role: 'target' });
    expect(metric('outcome:o1:actual')?.label).toContain('Associated program outcome');
    const input = request();
    input.loaded.data!.outcomes[0].metric_achieved = 0;
    input.loaded.data!.outcomes[0].metric_target = 0;
    expect(metric('outcome:o1:actual', input)).toMatchObject({ value: 0, state: 'complete' });
    expect(metric('outcome:o1:target', input)).toMatchObject({ value: 0, state: 'complete' });
  });

  it('captures scoped evidence and read observations without unrelated records or private notes', () => {
    const result = buildGrantReportSnapshot(request());
    const sources = result.doc!.attrs.reporting.sources;
    const ids = sources.map((item) => item.id);
    expect(ids).toContain('transaction:t1');
    expect(ids).toContain('transaction:t4');
    expect(ids).not.toContain('transaction:t2');
    expect(ids).not.toContain('transaction:t3');
    expect(ids).not.toContain('allocation:a2');
    expect(ids).not.toContain('outcome:o2');
    expect(JSON.stringify(result.doc)).not.toContain('Private notes');
    expect(sources.every((item) => item.evidenceRef === null)).toBe(true);
    expect(sources.find((item) => item.id === 'read:transactions')?.value).toMatchObject({
      rows: 4,
      count: 4,
      observation: { consistency: 'independent-pages', finishedAt: observedAt },
    });
    expect(sources.find((item) => item.id === 'outcome:o1')?.value).toMatchObject({
      measurement_period: '[2026-01-01,2026-04-01)',
    });
    expect(metric('grant:period-spending')?.sourceIds).toEqual(
      expect.arrayContaining([
        'grant:grant-1',
        'allocation:a1',
        'transaction:t1',
        'transaction:t4',
        'read:allocations',
        'read:transactions',
        'manual:reporting-currency',
      ]),
    );
  });

  it('records the human currency declaration and prominently preserves unselected recipient requirements', () => {
    const result = buildGrantReportSnapshot(request());
    const declaration = result.doc!.attrs.reporting.sources.find(
      (item) => item.id === 'manual:reporting-currency',
    );
    expect(declaration?.value).toMatchObject({
      currency: 'EUR',
      singleCurrencyConfirmed: true,
      actorId: 'actor-1',
      confirmedAt: observedAt,
    });
    expect(metric('grant:period-spending')?.provenance.gaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'material',
          statement: expect.stringMatching(/currency.*declared/i),
        }),
      ]),
    );
    expect(JSON.stringify(result.doc!.content)).toMatch(/Recipient requirements are unselected/);
    expect(JSON.stringify(result.doc!.content)).toContain('We completed the scheduled workshops.');
    expect(JSON.stringify(result.doc)).not.toContain('$');
  });

  it('allows a counted empty expense source to be zero only with complete approved allocation scope', () => {
    const input = request();
    const data = dataset();
    data.transactions = [];
    input.loaded = loaded(data);
    expect(metric('grant:period-spending', input)).toMatchObject({ value: 0, state: 'complete' });
    expect(metric('grant:period-spending', input)?.sourceIds).toContain('read:transactions');
    data.allocations = [];
    input.loaded = loaded(data);
    expect(metric('grant:period-spending', input)?.value).toBeNull();
  });

  it.each(['partial', 'failed'] as const)(
    'retains an incomplete draft for %s transaction coverage',
    (status) => {
      const input = request();
      input.loaded.status = 'partial';
      input.loaded.data!.transactionRead = status;
      input.loaded.reads.transactions!.status = status;
      input.loaded.reads.transactions!.error = {
        code: 'incomplete',
        message: 'Reload the incomplete source.',
      };
      const result = buildGrantReportSnapshot(input);
      expect(result.doc).not.toBeNull();
      expect(metric('grant:period-spending', input)).toMatchObject({ value: null, state: status });
      expect(result.issues.join(' ')).toMatch(/complete|incomplete/);
    },
  );

  it('does not accept a complete flag without a matching counted receipt', () => {
    const input = request();
    delete input.loaded.reads.transactions;
    expect(metric('grant:period-spending', input)?.value).toBeNull();
    input.loaded = loaded();
    input.loaded.reads.transactions!.count = 500;
    expect(metric('grant:period-spending', input)?.value).toBeNull();
  });

  it('retains missing outcome values and suppresses unsupported completeness', () => {
    const input = request();
    input.loaded.data!.outcomes[0].metric_achieved = null;
    expect(metric('outcome:o1:actual', input)).toMatchObject({ value: null, state: 'missing' });
    input.loaded.data!.outcomeRead = 'partial';
    input.loaded.reads.outcomes!.status = 'partial';
    expect(metric('outcome:o1:target', input)).toMatchObject({ value: null, state: 'partial' });
  });

  it('keeps attribution and outcome-window gaps in the document', () => {
    const input = request();
    input.loaded.data!.transactions[0].allocation_id = null;
    input.loaded.data!.outcomes[0].measurement_period = '[2025-12-01,2026-04-01)';
    const result = buildGrantReportSnapshot(input);
    expect(metric('grant:period-spending', input)?.value).toBeNull();
    expect(result.issues.join(' ')).toMatch(/attribution/);
    expect(result.issues.join(' ')).toMatch(/cannot be prorated/);
    expect(
      result.doc?.attrs.reporting.metrics.some((item) => item.id === 'outcome:o1:actual'),
    ).toBe(false);
  });
});

describe('snapshot rejection boundaries', () => {
  it.each(['JPY', 'KWD', 'ZZZ', '', 'eur'])(
    'rejects unsupported currency %s without guessing or rounding',
    (currency) => {
      const input = request();
      input.setup.currency = currency;
      const result = buildGrantReportSnapshot(input);
      expect(result.doc).toBeNull();
      expect(result.issues.join(' ')).toMatch(/currency/i);
    },
  );
  it('requires an explicit declaration and rejects known mixed currency', () => {
    const input = request();
    input.setup.singleCurrencyConfirmed = false;
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
    input.setup.singleCurrencyConfirmed = true;
    expect(
      buildGrantReportSnapshot({
        ...input,
        setup: { ...input.setup, knownSourceCurrencies: ['EUR', 'USD'] },
      }).doc,
    ).toBeNull();
  });
  it('normalizes negative ledger expenses against amount_awarded for period-spending and remaining metrics', () => {
    const input = request();
    input.loaded.data!.grant.amount_awarded = 250;
    input.loaded.data!.transactions[0].amount = -50.25;
    input.loaded.data!.transactions.push({
      id: 't5',
      nonprofit_id: 'org-1',
      grant_id: 'grant-1',
      allocation_id: 'a1',
      program_id: 'p1',
      transaction_date: '2026-02-15',
      amount: -100,
      transaction_type: 'expense',
    });
    input.loaded.reads.transactions!.rows = 5;
    input.loaded.reads.transactions!.count = 5;

    expect(metric('grant:awarded', input)).toMatchObject({ value: 250, state: 'complete' });
    expect(metric('grant:period-spending', input)).toMatchObject({
      value: 150.25,
      state: 'complete',
    });
    expect(metric('grant:remaining', input)).toMatchObject({ value: 99.75, state: 'complete' });
  });

  it.each([0.001, -0.001, Number.MAX_SAFE_INTEGER])(
    'rejects unsafe scoped monetary amount %s',
    (amount) => {
      const input = request();
      input.loaded.data!.transactions[0].amount = amount;
      expect(buildGrantReportSnapshot(input).doc).toBeNull();
      input.loaded = loaded();
      input.loaded.data!.allocations[0].allocated_amount = amount < 0 ? -1 : amount;
      expect(buildGrantReportSnapshot(input).doc).toBeNull();
    },
  );
  it('accepts ordinary cent amounts affected only by floating point representation', () => {
    const input = request();
    input.loaded.data!.transactions[0].amount = 0.29;
    expect(metric('grant:period-spending', input)?.value).toBe(0.29);
  });
  it('accepts large exact cent amounts without requiring exact binary multiplication', () => {
    const input = request();
    input.loaded.data!.transactions[0].amount = 262144.03;
    expect(metric('grant:period-spending', input)?.value).toBe(262144.03);
  });
  it.each(['missing', 'failed'] as const)(
    'does not manufacture a document for %s loading',
    (status) => {
      const input = request();
      input.loaded = { ...input.loaded, data: null, status };
      expect(buildGrantReportSnapshot(input).doc).toBeNull();
    },
  );
  it('rejects scope changes and duplicate identities before aggregation', () => {
    const input = request();
    input.setup.grantId = 'grant-2';
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
    input.setup.grantId = 'grant-1';
    input.loaded.data!.transactions[0].nonprofit_id = 'other-org';
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
    input.loaded = loaded();
    input.loaded.data!.transactions.push({
      ...input.loaded.data!.transactions[0],
      grant_id: 'grant-2',
    });
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
  });
  it('requires an actual actor, UUID artifact, and valid calendar dates', () => {
    const input = request();
    input.setup.actorId = '';
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
    input.setup.actorId = 'actor-1';
    input.artifactId = 'not-a-uuid';
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
    input.artifactId = artifactId;
    input.setup.periodStart = '2026-02-30';
    expect(buildGrantReportSnapshot(input).doc).toBeNull();
  });
});
