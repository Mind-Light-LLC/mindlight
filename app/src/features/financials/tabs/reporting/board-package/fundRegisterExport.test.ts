import { describe, it, expect } from 'vitest';
import type { ReportMetadata } from '@features/artifacts';
import { buildReportContent } from '@lib/export/reportDocument/content';
import { reportWorkbookSheets } from '@lib/export/reportWorkbook';
import { buildBoardPackageSnapshot, type BoardPackageSetup } from './buildBoardPackageSnapshot';
import { reportingMonth } from './period';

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

function fundRegisterSetup(overrides: Partial<BoardPackageSetup> = {}): BoardPackageSetup {
  return {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: '11111111-1111-4111-8111-111111111111',
    month: august,
    recipient: 'Board of Directors',
    preparer: 'A. Rivera',
    reviewer: 'M. Okafor',
    confirmedAt: '2026-10-15T12:00:00.000Z',
    currency: 'USD',
    cashOnHand: 12000,
    cashAsOf: null,
    cashSource: 'fund_register',
    ...overrides,
  };
}

function accountSetup(overrides: Partial<BoardPackageSetup> = {}): BoardPackageSetup {
  return {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: '11111111-1111-4111-8111-111111111111',
    month: august,
    recipient: 'Board of Directors',
    preparer: 'A. Rivera',
    reviewer: 'M. Okafor',
    confirmedAt: '2026-10-15T12:00:00.000Z',
    currency: 'USD',
    cashOnHand: 184320,
    cashAsOf: '2026-09-15',
    cashSource: 'accounts',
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
];
const donations = [
  {
    id: 'd1',
    amount: 500,
    status: 'completed',
    created_at: '2026-08-28T12:00:00Z',
    is_restricted: false,
  },
];

const letterhead = null;

describe('E2E: board package export pipeline: fund register', () => {
  it('PDF/Word content states the fund-register formula and no fabricated as-of', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-fr',
      transactions,
      donations,
      brand,
      setup: fundRegisterSetup(),
    });
    expect(result.doc).not.toBeNull();

    const revision = {
      artifactId: 'art-fr',
      nonprofitId: 'org-1',
      checkpointId: 'check-1',
      version: 1,
      savedAt: '2026-10-15T12:00:00.000Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: result.doc!,
    };
    const content = buildReportContent(revision, letterhead);

    const sourcesText = content.blocks
      .filter((b) => b.type === 'paragraph')
      .map((b) => b.runs?.map((r) => r.text).join('') ?? '')
      .join('\n');

    expect(sourcesText).toContain('The recorded fund register balance, not a period total.');
    expect(sourcesText).not.toContain('The connected bank balances as last reported');

    const cashLine = sourcesText.split('\n').find((l) => l.includes('Cash on hand'));
    expect(cashLine).toBeDefined();
    expect(cashLine).not.toContain('Inputs refreshed');

    expect(sourcesText).toContain('read:fund-register');
    expect(sourcesText).toContain('nonprofit_funds');
    expect(sourcesText).toContain('created_at');
    expect(sourcesText).not.toContain('bank_balances');
  });

  it('Excel workbook shows fund-register source and null as-of for cash', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-fr-xlsx',
      transactions,
      donations,
      brand,
      setup: fundRegisterSetup(),
    });
    expect(result.doc).not.toBeNull();

    const revision = {
      artifactId: 'art-fr-xlsx',
      nonprofitId: 'org-1',
      checkpointId: 'check-2',
      version: 1,
      savedAt: '2026-10-15T12:00:00.000Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: result.doc!,
    };
    const sheets = reportWorkbookSheets(revision, letterhead);

    const figuresSheet = sheets.find((s) => s.name === 'Figures');
    expect(figuresSheet).toBeDefined();
    const cashRow = figuresSheet!.rows.find((r) => r[0] === 'Cash on hand');
    expect(cashRow).toBeDefined();
    expect(cashRow![6]).toBeNull();
    expect(cashRow![7]).toBe('The recorded fund register balance, not a period total.');

    const sourcesSheet = sheets.find((s) => s.name === 'Sources');
    expect(sourcesSheet).toBeDefined();
    const fundSourceRow = sourcesSheet!.rows.find((r) => r[0] === 'read:fund-register');
    expect(fundSourceRow).toBeDefined();
    expect(fundSourceRow![1]).toBe('nonprofit_funds');
    expect(fundSourceRow![2]).toBe('created_at');
    expect(fundSourceRow![3]).toBe('complete');
    expect(sourcesSheet!.rows.find((r) => r[1] === 'bank_balances')).toBeUndefined();
  });

  it('saved artifact JSON has fund-register source record and provenance', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-fr-json',
      transactions,
      donations,
      brand,
      setup: fundRegisterSetup(),
    });
    expect(result.doc).not.toBeNull();
    const meta = result.doc!.attrs.reporting;

    expect(meta.sources[2].id).toBe('read:fund-register');
    expect(meta.sources[2].recordId).toBe('nonprofit_funds');
    expect(meta.sources[2].state).toBe('complete');

    const cash = meta.metrics.find((m) => m.id === 'board:cash-on-hand')!;
    expect(cash.provenance.sources[0].label).toBe('Recorded fund register');
    expect(cash.provenance.asOf).toBeNull();
    expect(cash.sourceIds).toContain('read:fund-register');
  });
});

describe('E2E: board package export pipeline: bank accounts (regression)', () => {
  it('PDF/Word content keeps the bank-balance formula and as-of', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-bank',
      transactions,
      donations,
      brand,
      setup: accountSetup(),
    });
    expect(result.doc).not.toBeNull();

    const revision = {
      artifactId: 'art-bank',
      nonprofitId: 'org-1',
      checkpointId: 'check-3',
      version: 1,
      savedAt: '2026-10-15T12:00:00.000Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: result.doc!,
    };
    const content = buildReportContent(revision, letterhead);
    const sourcesText = content.blocks
      .filter((b) => b.type === 'paragraph')
      .map((b) => b.runs?.map((r) => r.text).join('') ?? '')
      .join('\n');

    expect(sourcesText).toContain('The connected bank balances as last reported');
    expect(sourcesText).toContain('read:bank-balance');
    expect(sourcesText).toContain('bank_balances');
    expect(sourcesText).not.toContain('read:fund-register');
  });

  it('Excel workbook keeps bank-balance source and dated as-of for cash', () => {
    const result = buildBoardPackageSnapshot({
      artifactId: 'art-bank-xlsx',
      transactions,
      donations,
      brand,
      setup: accountSetup(),
    });
    expect(result.doc).not.toBeNull();

    const revision = {
      artifactId: 'art-bank-xlsx',
      nonprofitId: 'org-1',
      checkpointId: 'check-4',
      version: 1,
      savedAt: '2026-10-15T12:00:00.000Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: result.doc!,
    };
    const sheets = reportWorkbookSheets(revision, letterhead);

    const figuresSheet = sheets.find((s) => s.name === 'Figures');
    const cashRow = figuresSheet!.rows.find((r) => r[0] === 'Cash on hand');
    expect(cashRow![6]).toBe('2026-09-15');
    expect(cashRow![7]).toBe('The connected bank balances as last reported, not a period total.');

    const sourcesSheet = sheets.find((s) => s.name === 'Sources');
    const bankSourceRow = sourcesSheet!.rows.find((r) => r[0] === 'read:bank-balance');
    expect(bankSourceRow).toBeDefined();
    expect(bankSourceRow![1]).toBe('bank_balances');
  });
});
