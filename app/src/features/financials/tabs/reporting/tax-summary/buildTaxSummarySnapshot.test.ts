import { describe, expect, it } from 'vitest';
import { validateSavedReport, type ReportMetadata } from '@features/artifacts';
import { buildTaxSummarySnapshot, TAX_SUMMARY_TEMPLATE } from './buildTaxSummarySnapshot';
import type { TaxGiftLike } from './taxSummaryModel';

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
const gift = (over: Partial<TaxGiftLike>): TaxGiftLike => ({
  amount: 100,
  status: 'completed',
  received_date: '2025-04-02',
  created_at: '2025-04-03T12:00:00Z',
  is_noncash: false,
  deductible_amount: 100,
  donor_id: 'd1',
  currency: 'USD',
  ...over,
});
const request = () => ({
  artifactId: '11111111-1111-4111-8111-111111111111',
  donations: [
    gift({ amount: 250, deductible_amount: 250, donor_id: 'd1', received_date: '2025-01-15' }),
    gift({
      amount: 249.99,
      deductible_amount: 249.99,
      donor_id: 'd2',
      received_date: '2025-02-01',
    }),
    gift({ amount: 5000, deductible_amount: 5000, is_noncash: true, donor_id: 'd3' }),
    gift({ amount: 60, deductible_amount: null, donor_id: 'd2', received_date: '2025-09-09' }),
    gift({ amount: 30, deductible_amount: 30, received_date: null, created_at: null }),
    gift({ amount: 900, received_date: '2024-11-11' }),
  ],
  brand,
  setup: {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: 'staff-1',
    year: 2025,
    recipient: 'Auditors and the IRS file',
    preparer: 'A. Rivera, Finance Manager',
    reviewer: 'M. Okafor, Treasurer',
    confirmedAt: '2026-09-22T15:00:00.000Z',
    currency: 'USD',
  },
});

describe('buildTaxSummarySnapshot', () => {
  it('builds a valid saved report with eight figures carrying provenance, both tables and the gaps', () => {
    const built = buildTaxSummarySnapshot(request());
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.title).toBe('Tax summary, 2025');
    expect(meta.scope).toMatchObject({
      reportFamily: 'tax-summary',
      periodStart: '2025-01-01',
      periodEnd: '2025-12-31',
      bounds: 'inclusive',
      recipient: 'Auditors and the IRS file',
      preparer: 'A. Rivera, Finance Manager',
    });
    expect(meta.template).toMatchObject({
      id: 'mind-light-tax-summary',
      version: '1',
      effectiveDate: '2026-09-22',
    });
    expect(TAX_SUMMARY_TEMPLATE.framework).toMatch(/not a Form 990 schedule/);
    const cents = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);
    expect(meta.metrics.map((m) => [m.id, cents(m.value), m.unit, m.role, m.state])).toEqual([
      ['tax:gifts', 4, 'count', 'actual', 'partial'],
      ['tax:total', 5559.99, 'money', 'actual', 'partial'],
      ['tax:deductible', 5559.99, 'money', 'derived', 'partial'],
      ['tax:cash', 559.99, 'money', 'actual', 'partial'],
      ['tax:noncash', 5000, 'money', 'actual', 'partial'],
      ['tax:donors', 3, 'count', 'derived', 'partial'],
      ['tax:acknowledgment', 2, 'count', 'derived', 'partial'],
      ['tax:appraisal', 1, 'count', 'derived', 'partial'],
    ]);
    for (const metric of meta.metrics) {
      expect(metric.provenance.formula.length).toBeGreaterThan(20);
      expect(metric.provenance.sources).toEqual([
        expect.objectContaining({ kind: 'workspace', rowCount: 6 }),
      ]);
      expect(metric.sourceIds).toEqual(['read:donations']);
    }
    expect(meta.sources).toEqual([
      expect.objectContaining({
        id: 'read:donations',
        recordId: 'donations',
        dateField: 'received_date',
        state: 'complete',
        value: { rows: 6, counted: 4, year: 2025 },
      }),
    ]);
    const tables = built.doc!.content.filter((n) => n.type === 'table');
    expect(tables).toHaveLength(2);
    const byMonth = JSON.stringify(tables[0]);
    expect(byMonth).toContain('Deductible (USD)');
    expect(byMonth).toContain('September');
    expect(byMonth).toContain('5,559.99');
    const thresholds = JSON.stringify(tables[1]);
    expect(thresholds).toContain('Publication 1771');
    expect(thresholds).toContain('Form 8283');
    expect(thresholds).toContain('5,250.00');
    const headings = built
      .doc!.content.filter((n) => n.type === 'heading')
      .map((n) => n.content?.[0]?.text);
    expect(headings).toEqual([
      'Summary',
      'By month',
      'Acknowledgment thresholds',
      'Notes',
      'Sources and gaps',
    ]);
    const revalidated = validateSavedReport({
      artifactId: request().artifactId,
      nonprofitId: 'org-1',
      checkpointId: 'c1',
      version: 1,
      savedAt: '2026-09-22T15:00:00.000Z',
      actorId: 'staff-1',
      doc: built.doc!,
    });
    expect(revalidated.issues).toEqual([]);
  });

  it('turns an undated gift and a missing deductible amount into named gaps', () => {
    const built = buildTaxSummarySnapshot(request());
    const meta = built.doc!.attrs.reporting;
    const gifts = meta.metrics.find((m) => m.id === 'tax:gifts')!;
    expect(gifts.provenance.gaps).toEqual([
      expect.objectContaining({
        severity: 'material',
        statement: '1 gift carries no received or created date and cannot be placed in a month.',
      }),
    ]);
    const deductible = meta.metrics.find((m) => m.id === 'tax:deductible')!;
    expect(deductible.provenance.gaps.map((g) => g.statement)).toEqual([
      '1 gift carries no recorded deductible amount; the full gift amount stands in.',
      '1 gift carries no received or created date and cannot be placed in a month.',
    ]);
    expect(built.issues).toEqual([
      '1 gift carries no recorded deductible amount; the deductible total counts the full gift amount for it.',
      '1 gift carries no received or created date, so it is left out of every total until a date is recorded.',
    ]);
    expect(JSON.stringify(built.doc!.content)).toContain('left out of every total');
  });

  it('counts the acknowledgment threshold at exactly 250.00 and reads complete when nothing is missing', () => {
    const input = request();
    input.donations = [
      gift({ amount: 250, deductible_amount: 250, donor_id: 'd1' }),
      gift({ amount: 249.99, deductible_amount: 249.99, donor_id: 'd2' }),
    ];
    const built = buildTaxSummarySnapshot(input);
    const meta = built.doc!.attrs.reporting;
    expect(meta.metrics.find((m) => m.id === 'tax:acknowledgment')).toMatchObject({
      value: 1,
      state: 'complete',
    });
    expect(meta.metrics.every((m) => m.state === 'complete')).toBe(true);
    expect(built.issues).toEqual([]);
    expect(JSON.stringify(built.doc!.content)).toContain(
      'Every counted gift carries a date and a recorded deductible amount.',
    );
  });

  it('names the people the setup lacks and refuses invalid inputs without throwing', () => {
    const input = request();
    input.setup.preparer = '';
    expect(buildTaxSummarySnapshot(input).issues[0]).toBe('The report preparer is not selected.');
    const invalid = request();
    invalid.setup.confirmedAt = 'not a date';
    const refused = buildTaxSummarySnapshot(invalid);
    expect(refused.doc).toBeNull();
    expect(refused.issues.length).toBeGreaterThan(0);
  });
});
