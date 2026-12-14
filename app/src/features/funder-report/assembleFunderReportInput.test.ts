import { describe, expect, it } from 'vitest';
import {
  assembleFunderReportInput,
  derivePeriod,
  fundedProgramIds,
} from './assembleFunderReportInput';
import type {
  AllocationRowLike,
  AssembleArgs,
  OutcomeRowLike,
  TransactionRowLike,
} from './reportSourceTypes';
import { buildFunderReport } from '@lib/export/funderReport/model';
import { measurementPeriod } from './reportScope';

const allocation = (patch: Partial<AllocationRowLike> = {}): AllocationRowLike => ({
  id: 'a1',
  nonprofit_id: 'org1',
  grant_id: 'grant1',
  program_id: 'p1',
  allocated_amount: 20000,
  status: 'approved',
  ...patch,
});
const expense = (patch: Partial<TransactionRowLike> = {}): TransactionRowLike => ({
  id: 't1',
  nonprofit_id: 'org1',
  grant_id: 'grant1',
  allocation_id: 'a1',
  program_id: 'p1',
  transaction_date: '2026-06-01',
  amount: 5000,
  transaction_type: 'expense',
  ...patch,
});
const outcome = (patch: Partial<OutcomeRowLike> = {}): OutcomeRowLike => ({
  id: 'o1',
  nonprofit_id: 'org1',
  program_id: 'p1',
  metric_name: 'People served',
  metric_target: 10,
  metric_achieved: 0,
  metric_unit: 'people',
  measurement_period: '[2026-04-01,2026-07-01)',
  source_attribution: 'staff record',
  ...patch,
});
function args(patch: Partial<AssembleArgs> = {}): AssembleArgs {
  return {
    nonprofitId: 'org1',
    grantId: 'grant1',
    organizationName: 'Example nonprofit',
    grant: {
      id: 'grant1',
      nonprofit_id: 'org1',
      amount_requested: 99000,
      project_period_start: '2026-01-01',
      project_period_end: '2026-12-31',
    },
    period: { start: '2026-04-01', end: '2026-06-30' },
    allocations: [allocation()],
    programs: [{ id: 'p1', name: 'Shared program' }],
    outcomes: [outcome()],
    transactions: [expense()],
    transactionRead: 'complete',
    allocationRead: 'complete',
    outcomeRead: 'complete',
    programRead: 'complete',
    asOf: '2026-07-01T00:00:00Z',
    ...patch,
  };
}
const spent = (input: AssembleArgs) =>
  buildFunderReport(assembleFunderReportInput(input)).figures.find((f) => f.key === 'spent');

describe('grant report attribution', () => {
  it('reconciles the shared-program 17000 fixture to 5000 for the selected grant and quarter', () => {
    const input = assembleFunderReportInput(
      args({
        allocations: [allocation(), allocation({ id: 'a2', grant_id: 'grant2' })],
        transactions: [
          expense(),
          expense({ id: 't2', grant_id: 'grant2', allocation_id: 'a2', amount: 10000 }),
          expense({ id: 't3', transaction_date: '2026-03-31', amount: 2000 }),
        ],
      }),
    );
    expect(input.spend.map((s) => s.sourceId)).toEqual(['t1']);
    expect(buildFunderReport(input).figures.find((f) => f.key === 'spent')?.value).toBe(5000);
    expect(input.allocations.map((a) => a.id)).toEqual(['a1']);
  });
  it.each(['2026-04-01', '2026-06-30'])('includes the inclusive date boundary %s', (date) => {
    expect(spent(args({ transactions: [expense({ transaction_date: date })] }))?.value).toBe(5000);
  });
  it.each(['2026-03-31', '2026-07-01'])('excludes outside-period date %s', (date) => {
    expect(
      assembleFunderReportInput(args({ transactions: [expense({ transaction_date: date })] }))
        .spend,
    ).toEqual([]);
  });
  it('excludes other organizations and non-expense records', () => {
    const input = assembleFunderReportInput(
      args({
        transactions: [
          expense(),
          expense({ id: 'foreign', nonprofit_id: 'org2' }),
          expense({ id: 'income', transaction_type: 'donation' }),
        ],
      }),
    );
    expect(input.spend).toHaveLength(1);
  });
  it.each([
    { grant_id: 'grant2' },
    { allocation_id: null },
    { allocation_id: 'unknown' },
    { program_id: 'other' },
    { transaction_date: null },
    { transaction_date: '2026-02-30' },
    { amount: null },
    { amount: Number.NaN },
    { amount: Number.POSITIVE_INFINITY },
    { amount: 0.001 },
  ])('withholds totals when a relevant expense is inconsistent: %j', (patch) => {
    const input = args({ transactions: [expense(), expense({ id: 'bad', ...patch })] });
    expect(spent(input)?.value).toBeNull();
    expect(spent(input)?.provenance.gaps.length).toBeGreaterThan(0);
  });
  it('requires an approved allocation owned by the selected nonprofit', () => {
    for (const patch of [{ status: 'proposed' }, { nonprofit_id: 'org2' }]) {
      expect(spent(args({ allocations: [allocation(patch)] }))?.value).toBeNull();
    }
  });
  it('requires transaction dates within the approved allocation window', () => {
    expect(
      spent(args({ allocations: [allocation({ time_window_end: '2026-05-31' })] }))?.value,
    ).toBeNull();
  });
  it('deduplicates identical IDs and blocks conflicting copies', () => {
    expect(spent(args({ transactions: [expense(), expense()] }))?.value).toBe(5000);
    expect(spent(args({ transactions: [expense(), expense({ amount: 6000 })] }))?.value).toBeNull();
  });
  it('resolves nullable redundant grant and program IDs through the approved allocation', () => {
    expect(
      spent(args({ transactions: [expense({ grant_id: null, program_id: null })] }))?.value,
    ).toBe(5000);
  });
  it.each(['partial', 'failed', 'unverified', undefined] as const)(
    'does not infer source completeness from rows: %s',
    (status) => {
      expect(spent(args({ transactionRead: status }))?.value).toBeNull();
    },
  );
  it('preserves recorded and complete zero while an unverified source stays unknown', () => {
    expect(spent(args({ transactions: [expense({ amount: 0 })] }))?.value).toBe(0);
    expect(spent(args({ transactions: [] }))?.value).toBe(0);
    expect(spent(args({ transactions: [], transactionRead: 'unverified' }))?.value).toBeNull();
  });
  it('never substitutes a requested amount for an awarded amount', () => {
    const input = assembleFunderReportInput(args());
    expect(input.amountAwarded).toBeNull();
    expect(input.spendBasis).toBe('reporting-period');
    expect(buildFunderReport(input).figures.find((f) => f.key === 'remaining')?.value).toBeNull();
  });
  it('normalizes negative ledger expenses and computes remaining against amount_awarded on project-to-date periods', () => {
    const input = assembleFunderReportInput(
      args({
        grant: {
          id: 'grant1',
          nonprofit_id: 'org1',
          amount_awarded: 50000,
          amount_requested: 99000,
          project_period_start: '2026-01-01',
          project_period_end: '2026-12-31',
        },
        period: { start: '2026-01-01', end: '2026-06-30' },
        transactions: [
          expense({ id: 't-neg-1', amount: -100, transaction_date: '2026-04-10' }),
          expense({ id: 't-neg-2', amount: -50.25, transaction_date: '2026-05-15' }),
        ],
      }),
    );
    expect(input.amountAwarded).toBe(50000);
    expect(input.spendBasis).toBe('project-to-date');
    const report = buildFunderReport(input);
    expect(report.figures.find((f) => f.key === 'awarded')?.value).toBe(50000);
    expect(report.figures.find((f) => f.key === 'spent')?.value).toBe(150.25);
    expect(report.figures.find((f) => f.key === 'remaining')?.value).toBe(49849.75);
  });
  it('uses the selected period before the actual grant project dates', () => {
    const input = assembleFunderReportInput(args());
    expect(input.periodStart).toBe('2026-04-01');
    expect(derivePeriod(args().grant, [])).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(derivePeriod(null, [])).toEqual({ start: null, end: null });
  });
  it('keeps only approved program identities', () => {
    expect(
      fundedProgramIds([
        allocation(),
        allocation({ id: 'a2' }),
        allocation({ id: 'a3', status: 'proposed', program_id: 'p2' }),
      ]),
    ).toEqual(['p1']);
  });
});

describe('outcome measurement periods', () => {
  it('parses canonical PostgreSQL exclusive upper bounds', () => {
    expect(measurementPeriod('[2026-04-01,2026-07-01)')).toEqual({
      start: '2026-04-01',
      end: '2026-06-30',
    });
  });
  it('retains measured zero and excludes out-of-period and cross-organization outcomes', () => {
    const input = assembleFunderReportInput(
      args({
        outcomes: [
          outcome(),
          outcome({ id: 'other-org', nonprofit_id: 'org2' }),
          outcome({ id: 'later', measurement_period: '[2026-07-01,2026-10-01)' }),
        ],
      }),
    );
    expect(input.outcomes.map((o) => o.id)).toEqual(['o1']);
    expect(input.outcomes[0].metric_achieved).toBe(0);
  });
  it.each([null, 'empty', '[2026-01-01,2026-07-01)', '(,2026-07-01)'])(
    'discloses unbounded or partly overlapping period %s',
    (period) => {
      const input = assembleFunderReportInput(
        args({ outcomes: [outcome({ measurement_period: period })] }),
      );
      expect(input.outcomes).toEqual([]);
      expect(input.scopeIssues?.length).toBeGreaterThan(0);
    },
  );
});

describe('source revision and allocation coverage regressions', () => {
  it('detects relevant identities reassigned to another grant', () => {
    expect(
      spent(args({ allocations: [allocation(), allocation({ grant_id: 'grant2' })] }))?.value,
    ).toBeNull();
    expect(
      spent(
        args({ transactions: [expense(), expense({ grant_id: 'grant2', allocation_id: 'a2' })] }),
      )?.value,
    ).toBeNull();
  });
  it('ignores conflicting identities that only belong to another grant', () => {
    const other = { id: 't2', grant_id: 'grant2', allocation_id: 'a2' };
    expect(
      spent(args({ transactions: [expense(), expense(other), expense({ ...other, amount: 1 })] }))
        ?.value,
    ).toBe(5000);
  });
  it('counts identical allocation records once and blocks conflicting copies', () => {
    const input = assembleFunderReportInput(args({ allocations: [allocation(), allocation()] }));
    expect(buildFunderReport(input).figures.find((f) => f.key === 'allocated')?.value).toBe(20000);
    expect(
      spent(args({ allocations: [allocation(), allocation({ allocated_amount: 1 })] }))?.value,
    ).toBeNull();
  });
  it('finds conflicting transaction dates before excluding other periods', () => {
    expect(
      spent(args({ transactions: [expense(), expense({ transaction_date: '2026-07-01' })] }))
        ?.value,
    ).toBeNull();
  });
  it('does not attribute outcomes to a grant allocation that starts later', () => {
    const input = assembleFunderReportInput(
      args({ allocations: [allocation({ time_window_start: '2026-07-01' })] }),
    );
    expect(input.outcomes).toEqual([]);
    expect(input.scopeIssues?.length).toBeGreaterThan(0);
  });
});
