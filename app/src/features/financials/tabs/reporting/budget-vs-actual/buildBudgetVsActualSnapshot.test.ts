import { describe, expect, it } from 'vitest';
import { validateSavedReport, type ReportMetadata } from '@features/artifacts';
import { buildBudgetVsActualSnapshot } from './buildBudgetVsActualSnapshot';

const brand: ReportMetadata['brand'] = {
  theme: {
    orgName: 'Riverbend Community Kitchen',
    logoUrl: null,
    accent: '#466044',
    accentInk: '#334433',
    fontHeading: 'Liberation Sans',
    fontBody: 'Liberation Sans',
    ground: '#ffffff',
    ink: '#14110b',
  },
  logo: { state: 'missing', sourceUrl: null, dataUrl: null, sha256: null },
  fontStatus: 'fallback',
};

const request = () => ({
  artifactId: '11111111-1111-4111-8111-111111111111',
  budget: {
    id: 'b1',
    name: 'FY2026 operating budget',
    status: 'active',
    fiscalYear: 2026,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    totalAmount: 28000,
  },
  lines: [
    { id: 'l1', programId: 'p1', category: null, plannedAmount: 20000 },
    { id: 'l2', programId: 'p2', category: null, plannedAmount: 8000 },
  ],
  programs: [
    { id: 'p1', name: 'Meals' },
    { id: 'p2', name: 'Youth' },
  ],
  transactions: [
    {
      id: 't1',
      transaction_type: 'expense',
      amount: 12000,
      program_id: 'p1',
      transaction_date: '2026-03-04',
    },
    {
      id: 't2',
      transaction_type: 'expense',
      amount: 400,
      program_id: null,
      transaction_date: '2026-05-05',
    },
  ],
  brand,
  setup: {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: 'staff-1',
    recipient: 'Board of Directors',
    preparer: 'A. Rivera, Finance Manager',
    reviewer: 'M. Okafor, Treasurer',
    confirmedAt: '2026-09-17T06:00:00.000Z',
    currency: 'USD',
    fiscalYearStartMonth: 1,
  },
});

describe('buildBudgetVsActualSnapshot', () => {
  it('builds a valid saved report with three figures, the program table and the gaps', () => {
    const built = buildBudgetVsActualSnapshot(request());
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.title).toBe('Budget vs Actual, 2026-01-01 to 2026-12-31');
    expect(meta.scope).toMatchObject({
      reportFamily: 'budget-vs-actual',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      programIds: ['p1', 'p2'],
      preparer: 'A. Rivera, Finance Manager',
    });
    expect(meta.template.id).toBe('mind-light-budget-vs-actual');
    expect(meta.metrics.map((m) => [m.id, m.value, m.role, m.state])).toEqual([
      ['bva:planned', 28000, 'target', 'complete'],
      ['bva:actual', 12400, 'actual', 'partial'],
      ['bva:variance', 15600, 'derived', 'partial'],
    ]);
    expect(meta.sources.map((s) => s.id)).toEqual(['read:budget', 'read:transactions']);
    const table = built.doc!.content.find((n) => n.type === 'table');
    const rows = (table?.content ?? []).map((row) =>
      (row.content ?? []).map((c) => JSON.stringify(c.content)),
    );
    expect(rows).toHaveLength(5);
    expect(JSON.stringify(rows[0])).toContain('Planned (USD)');
    expect(JSON.stringify(rows[1])).toContain('Meals');
    expect(JSON.stringify(rows[1])).toContain('12,000.00');
    expect(JSON.stringify(rows[3])).toContain('Not coded to a program');
    expect(JSON.stringify(rows[4])).toContain('Total');
    expect(JSON.stringify(rows[4])).toContain('15,600.00');
    expect(built.issues).toEqual([
      '1 expense in the period is not coded to a program and sits on their own row.',
    ]);
    const revalidated = validateSavedReport({
      artifactId: request().artifactId,
      nonprofitId: 'org-1',
      checkpointId: 'c1',
      version: 1,
      savedAt: '2026-09-17T06:00:00.000Z',
      actorId: 'staff-1',
      doc: built.doc!,
    });
    expect(revalidated.issues).toEqual([]);
  });

  it('names the people the setup lacks and refuses invalid inputs without throwing', () => {
    const input = request();
    input.setup.preparer = '';
    const built = buildBudgetVsActualSnapshot(input);
    expect(built.doc).not.toBeNull();
    expect(built.issues[0]).toBe('The report preparer is not selected.');
    const broken = request();
    broken.transactions = [
      { id: 'x', amount: 'nine' as unknown as number, transaction_date: null },
    ];
    expect(buildBudgetVsActualSnapshot(broken).doc).not.toBeNull();
    const invalid = request();
    invalid.setup.confirmedAt = 'not a date';
    const refused = buildBudgetVsActualSnapshot(invalid);
    expect(refused.doc).toBeNull();
    expect(refused.issues.length).toBeGreaterThan(0);
  });
});
