import { describe, expect, it } from 'vitest';
import type { ReportMetadata } from '@features/artifacts';
import { buildBoardPackageSnapshot, type BoardPackageSetup } from './buildBoardPackageSnapshot';
import { completedMonths, periodInstants, reportingMonth } from './period';

const brand: ReportMetadata['brand'] = {
  theme: {
    orgName: 'Riverbend Community Kitchen',
    logoUrl: null,
    accent: '#1c4f85',
    accentInk: '#1c4f85',
    fontHeading: 'Liberation Sans',
    fontBody: 'Liberation Sans',
    ground: '#ffffff',
    ink: '#14110b',
  },
  logo: { state: 'missing', sourceUrl: null, dataUrl: null, sha256: null },
  fontStatus: 'fallback',
};

const august = reportingMonth(2026, 7);

function setup(overrides: Partial<BoardPackageSetup> = {}): BoardPackageSetup {
  return {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: '11111111-1111-4111-8111-111111111111',
    month: august,
    recipient: 'Board of Directors',
    preparer: 'A. Rivera',
    reviewer: 'M. Okafor',
    confirmedAt: '2026-09-15T16:00:00.000Z',
    currency: 'USD',
    cashOnHand: 184320,
    cashAsOf: '2026-09-15',
    ...overrides,
  };
}

const transactions = [
  {
    id: 't1',
    transaction_type: 'income',
    amount: 12500,
    transaction_date: '2026-08-03',
    fund_type: 'temporarily_restricted',
    program_id: 'p1',
    category: 'Grants',
  },
  {
    id: 't2',
    transaction_type: 'expense',
    amount: -34900,
    transaction_date: '2026-08-15',
    program_id: 'p1',
    category: 'Salaries',
  },
  {
    id: 't3',
    transaction_type: 'expense',
    amount: -5200,
    transaction_date: '2026-07-31',
    program_id: 'p1',
    category: 'Occupancy',
  },
];
const donations = [
  {
    id: 'd1',
    amount: 500,
    status: 'completed',
    created_at: '2026-08-28T12:00:00Z',
    is_restricted: false,
  },
  {
    id: 'd2',
    amount: 250,
    status: 'pending',
    created_at: '2026-08-29T12:00:00Z',
    is_restricted: false,
  },
];

describe('reporting months', () => {
  it('lists the last completed months newest first with whole-month bounds', () => {
    const months = completedMonths(new Date('2026-09-15T12:00:00Z'), 3);
    expect(months.map((m) => m.key)).toEqual(['2026-08', '2026-07', '2026-06']);
    expect(months[0]).toMatchObject({
      label: 'August 2026',
      periodStart: '2026-08-01',
      periodEnd: '2026-08-31',
    });
    expect(completedMonths(new Date('2026-01-10T00:00:00Z'), 2).map((m) => m.key)).toEqual([
      '2025-12',
      '2025-11',
    ]);
    expect(periodInstants(august)).toEqual({
      start: '2026-08-01T00:00:00.000Z',
      end: '2026-08-31T23:59:59.999Z',
    });
  });
});

describe('buildBoardPackageSnapshot', () => {
  it('prepares a valid document whose figures are metrics with provenance', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-1',
      transactions,
      donations,
      brand,
      setup: setup(),
    });
    expect(result.doc).not.toBeNull();
    const meta = result.doc!.attrs.reporting;
    expect(meta.title).toBe('Board package, August 2026');
    expect(meta.scope).toMatchObject({
      reportFamily: 'board-package',
      periodStart: '2026-08-01',
      periodEnd: '2026-08-31',
      recipient: 'Board of Directors',
      preparer: 'A. Rivera',
      reviewer: 'M. Okafor',
      grantId: null,
    });
    expect(meta.template.id).toBe('mind-light-board-package');
    const byId = Object.fromEntries(meta.metrics.map((m) => [m.id, m]));
    expect(byId['board:money-in'].value).toBe(13000);
    expect(byId['board:money-out'].value).toBe(34900);
    expect(byId['board:restricted-in'].value).toBe(12500);
    expect(byId['board:unrestricted-in'].value).toBe(500);
    expect(byId['board:cash-on-hand']).toMatchObject({ value: 184320, state: 'complete' });
    expect(byId['board:money-in'].provenance.sources[0]).toMatchObject({
      kind: 'workspace',
      rowCount: 2,
    });
    expect(meta.sources.map((s) => s.id)).toEqual([
      'read:transactions',
      'read:donations',
      'read:bank-balance',
    ]);
    expect(meta.sources[0].value).toEqual({ rows: 3, rowsInPeriod: 2 });
    const headings = result
      .doc!.content.filter((n) => n.type === 'heading')
      .map((n) => n.content?.[0]?.text);
    expect(headings).toEqual([
      'Memo from the Executive Director',
      'Money in and out',
      'Cash position',
      'Coding and sources',
    ]);
    expect(result.doc!.content.filter((n) => n.type === 'reportMetric')).toHaveLength(5);
    expect(meta.review.status).toBe('draft');
  });

  it('states an unknown bank balance as a gap, never as zero', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-2',
      transactions,
      donations,
      brand,
      setup: setup({ cashOnHand: null, cashAsOf: null }),
    });
    const cash = result.doc!.attrs.reporting.metrics.find((m) => m.id === 'board:cash-on-hand')!;
    expect(cash.value).toBeNull();
    expect(cash.state).toBe('missing');
    expect(cash.provenance.displayValue).toBe('Not available');
    expect(cash.provenance.gaps[0].statement).toMatch(/No bank balance is connected/);
    expect(result.issues).toContain('No bank balance is connected, so cash on hand is not stated.');
    expect(result.doc!.attrs.reporting.sources[2].state).toBe('missing');
  });

  it('carries uncoded transactions as a material gap on the flow figures', () => {
    const uncoded = [
      ...transactions,
      {
        id: 't4',
        transaction_type: 'expense',
        amount: -900,
        transaction_date: '2026-08-20',
        program_id: null,
        category: null,
      },
    ];
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-3',
      transactions: uncoded,
      donations,
      brand,
      setup: setup(),
    });
    const out = result.doc!.attrs.reporting.metrics.find((m) => m.id === 'board:money-out')!;
    expect(out.value).toBe(35800);
    expect(out.state).toBe('partial');
    expect(out.provenance.gaps.some((g) => /need coding/.test(g.statement))).toBe(true);
  });

  it('names a missing preparer or reviewer instead of inventing one', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-4',
      transactions,
      donations,
      brand,
      setup: setup({ reviewer: '  ' }),
    });
    expect(result.doc).not.toBeNull();
    expect(result.issues).toContain('The report reviewer is not selected.');
  });

  it('refuses inputs that break the report contract', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-5',
      transactions,
      donations,
      brand,
      setup: setup({ nonprofitId: '' }),
    });
    expect(result.doc).toBeNull();
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it('labels fund-register cash honestly, not as a connected bank balance', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-6',
      transactions,
      donations,
      brand,
      setup: setup({
        cashSource: 'fund_register',
        cashOnHand: 12000,
        cashAsOf: null,
      }),
    });
    expect(result.doc).not.toBeNull();
    const meta = result.doc!.attrs.reporting;

    // The source record must not claim a bank-balance read.
    const cashSource = meta.sources.find((s) => s.id === 'read:fund-register')!;
    expect(cashSource).toBeDefined();
    expect(cashSource.recordId).toBe('nonprofit_funds');
    expect(cashSource.dateField).toBe('created_at');
    expect(cashSource.state).toBe('complete');

    // The bank-balance source record is absent when reading from the fund register.
    expect(meta.sources.find((s) => s.id === 'read:bank-balance')).toBeUndefined();

    const cash = meta.metrics.find((m) => m.id === 'board:cash-on-hand')!;
    expect(cash.value).toBe(12000);
    expect(cash.state).toBe('complete');
    expect(cash.sourceIds).toContain('read:fund-register');
    expect(cash.provenance.formula).toBe('The recorded fund register balance, not a period total.');
    expect(cash.provenance.sources[0].label).toBe('Recorded fund register');
    expect(cash.provenance.sources[0].kind).toBe('workspace');
    // No observation date: the as-of must not be fabricated as the preparation instant.
    expect(cash.provenance.asOf).toBeNull();
  });

  it('uses the register date for as-of when the fund register carries one', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-7',
      transactions,
      donations,
      brand,
      setup: setup({
        cashSource: 'fund_register',
        cashOnHand: 12000,
        cashAsOf: '2026-10-10',
      }),
    });
    expect(result.doc).not.toBeNull();
    const cash = result.doc!.attrs.reporting.metrics.find((m) => m.id === 'board:cash-on-hand')!;
    expect(cash.provenance.asOf).toBe('2026-10-10');
    expect(cash.provenance.sources[0].detail).toBe('As of 2026-10-10');
  });

  it('describes the draft from recorded fund balances, not bank balances, in the body', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-8',
      transactions,
      donations,
      brand,
      setup: setup({
        cashSource: 'fund_register',
        cashOnHand: 12000,
        cashAsOf: null,
      }),
    });
    expect(result.doc).not.toBeNull();
    const text = result
      .doc!.content.filter((n) => n.type === 'paragraph')
      .map((n) => n.content?.[0]?.text)
      .join('\n');
    expect(text).toContain('recorded fund balances');
    expect(text).toContain('fund register is recorded');
    expect(text).not.toContain('bank balance is connected');
  });

  it('keeps the bank-balance provenance for the accounts source (regression)', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-9',
      transactions,
      donations,
      brand,
      // No cashSource set: defaults to 'accounts'.
      setup: setup(),
    });
    expect(result.doc).not.toBeNull();
    const meta = result.doc!.attrs.reporting;
    expect(meta.sources.find((s) => s.id === 'read:bank-balance')).toBeDefined();
    expect(meta.sources.find((s) => s.id === 'read:fund-register')).toBeUndefined();
    expect(meta.sources[2].recordId).toBe('bank_balances');
    const cash = meta.metrics.find((m) => m.id === 'board:cash-on-hand')!;
    expect(cash.provenance.formula).toBe(
      'The connected bank balances as last reported, not a period total.',
    );
    expect(cash.provenance.sources[0].label).toBe('Connected bank balances');
    expect(cash.provenance.sources[0].kind).toBe('integration');
    expect(cash.sourceIds).toContain('read:bank-balance');
  });
});
