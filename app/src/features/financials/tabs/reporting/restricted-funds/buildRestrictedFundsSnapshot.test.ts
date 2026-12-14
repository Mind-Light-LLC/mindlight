import { describe, expect, it } from 'vitest';
import { validateSavedReport, type ReportMetadata } from '@features/artifacts';
import { buildRestrictedFundsSnapshot } from './buildRestrictedFundsSnapshot';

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
const period = { key: 'fy2026', label: 'Fiscal year 2026', start: '2026-01-01', end: '2026-12-31' };
const request = () => ({
  artifactId: '11111111-1111-4111-8111-111111111111',
  transactions: [
    {
      transaction_type: 'income',
      amount: 5000,
      transaction_date: '2025-11-02',
      fund_type: 'temporarily_restricted',
    },
    {
      transaction_type: 'income',
      amount: 20000,
      transaction_date: '2026-03-04',
      fund_type: 'temporarily_restricted',
    },
    { transaction_type: 'income', amount: 900, transaction_date: '2026-06-02', fund_type: null },
  ],
  donations: [
    { amount: 2500, status: 'completed', created_at: '2026-02-10T12:00:00Z', fund_id: 'f-meals' },
  ],
  funds: [
    {
      id: 'f-meals',
      name: 'Meals for Seniors grant',
      restrictionType: 'temporarily',
      netAssetClass: null,
      programId: 'p1',
      purpose: null,
      expiresAt: '2026-12-31',
      balance: 15000,
      status: 'active',
    },
  ],
  releases: [
    {
      id: 'r1',
      fundId: 'f-meals',
      amount: 6000,
      releasedOn: '2026-04-01',
      satisfiedBy: 'purpose',
      note: null,
    },
  ],
  programNames: { p1: 'Meals' },
  brand,
  setup: {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: 'staff-1',
    period,
    recipient: 'Board of Directors',
    preparer: 'A. Rivera, Finance Manager',
    reviewer: 'M. Okafor, Treasurer',
    confirmedAt: '2026-09-17T15:00:00.000Z',
    currency: 'USD',
  },
});

describe('buildRestrictedFundsSnapshot', () => {
  it('builds a valid saved report with four figures, both tables and the gaps', () => {
    const built = buildRestrictedFundsSnapshot(request());
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.title).toBe('Restricted funds, Fiscal year 2026');
    expect(meta.scope).toMatchObject({
      reportFamily: 'restricted-funds-rollforward',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      preparer: 'A. Rivera, Finance Manager',
    });
    expect(meta.template.id).toBe('mind-light-restricted-funds-rollforward');
    expect(meta.metrics.map((m) => [m.id, m.value, m.role, m.state])).toEqual([
      ['rf:opening', 5000, 'derived', 'partial'],
      ['rf:additions', 22500, 'actual', 'partial'],
      ['rf:releases', 6000, 'actual', 'complete'],
      ['rf:closing', 21500, 'derived', 'partial'],
    ]);
    expect(meta.sources.map((s) => [s.id, s.state])).toEqual([
      ['read:transactions', 'complete'],
      ['read:donations', 'complete'],
      ['read:funds', 'complete'],
      ['read:releases', 'complete'],
    ]);
    const tables = built.doc!.content.filter((n) => n.type === 'table');
    expect(tables).toHaveLength(2);
    const byClass = JSON.stringify(tables[0]);
    expect(byClass).toContain('With donor restrictions: purpose or time');
    expect(byClass).toContain('22,500.00');
    expect(byClass).toContain('Not classified');
    expect(byClass).toContain('900.00');
    const byFund = JSON.stringify(tables[1]);
    expect(byFund).toContain('Meals for Seniors grant');
    expect(byFund).toContain('15,000.00');
    expect(byFund).toContain('6,000.00');
    expect(built.issues).toEqual([
      '1 receipt in the period carries no restriction class and sits on the "Not classified" row; the restricted totals exclude it.',
    ]);
    const revalidated = validateSavedReport({
      artifactId: request().artifactId,
      nonprofitId: 'org-1',
      checkpointId: 'c1',
      version: 1,
      savedAt: '2026-09-17T15:00:00.000Z',
      actorId: 'staff-1',
      doc: built.doc!,
    });
    expect(revalidated.issues).toEqual([]);
  });

  it('marks releases partial when none are readable and says who can read them', () => {
    const input = request();
    input.releases = [];
    input.funds = [];
    const built = buildRestrictedFundsSnapshot(input);
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.metrics.find((m) => m.id === 'rf:releases')).toMatchObject({
      value: 0,
      state: 'partial',
    });
    expect(meta.sources.find((s) => s.id === 'read:releases')?.state).toBe('partial');
    expect(JSON.stringify(meta.metrics)).toContain('founder, executive director, owner or admin');
    expect(JSON.stringify(built.doc!.content)).toContain(
      'No restricted funds are named in the Funds register.',
    );
    expect(built.issues[0]).toMatch(/No releases from restriction are readable/);
  });

  it('names the people the setup lacks and refuses invalid inputs without throwing', () => {
    const input = request();
    input.setup.preparer = '';
    expect(buildRestrictedFundsSnapshot(input).issues[0]).toBe(
      'The report preparer is not selected.',
    );
    const invalid = request();
    invalid.setup.confirmedAt = 'not a date';
    const refused = buildRestrictedFundsSnapshot(invalid);
    expect(refused.doc).toBeNull();
    expect(refused.issues.length).toBeGreaterThan(0);
  });
});
