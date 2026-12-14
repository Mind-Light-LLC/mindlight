import { describe, expect, it } from 'vitest';
import { validateSavedReport, type ReportMetadata } from '@features/artifacts';
import { buildDonorRelationsSnapshot } from './buildDonorRelationsSnapshot';
import type { DonorGiftLike } from './donorRelationsModel';
import { DONOR_TABLE_CAP } from './donorRelationsTables';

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
const gift = (over: Partial<DonorGiftLike>): DonorGiftLike => ({
  status: 'completed',
  amount: 0,
  ...over,
});
const donations: DonorGiftLike[] = [
  gift({
    donor_id: 'd1',
    donor_name: 'Ana Rivera',
    donor_email: 'ana@example.org',
    amount: 500,
    received_date: '2026-03-01',
  }),
  gift({
    donor_id: 'd1',
    donor_name: 'Ana Rivera',
    donor_email: 'ana@example.org',
    amount: 100,
    received_date: '2025-06-01',
  }),
  gift({
    donor_email: 'bo@example.org',
    donor_name: 'Bo Chen',
    amount: 1200,
    created_at: '2026-01-05T10:00:00Z',
  }),
  gift({ is_anonymous: true, donor_name: 'Eli Fox', amount: 75, received_date: '2026-08-08' }),
  gift({ amount: 25, received_date: '2026-08-09' }),
];
const request = (over: Partial<{ donations: DonorGiftLike[] }> = {}) => ({
  artifactId: '11111111-1111-4111-8111-111111111111',
  donations: over.donations ?? donations,
  brand,
  setup: {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: 'staff-1',
    year: 2026,
    recipient: 'Board of Directors',
    preparer: 'A. Rivera, Finance Manager',
    reviewer: 'M. Okafor, Treasurer',
    confirmedAt: '2026-09-22T15:00:00.000Z',
    currency: 'USD',
  },
});
const texts = (nodes: unknown): string => JSON.stringify(nodes);

describe('buildDonorRelationsSnapshot', () => {
  it('builds a valid saved report with six figures carrying provenance, the donor table and the gaps', () => {
    const built = buildDonorRelationsSnapshot(request());
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.title).toBe('Donor relations, 2026');
    expect(meta.scope).toMatchObject({
      reportFamily: 'donor-relations',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      recipient: 'Board of Directors',
      preparer: 'A. Rivera, Finance Manager',
    });
    expect(meta.template.id).toBe('mind-light-donor-relations-report');
    expect(meta.template.framework).toMatch(/IRS Publication 1771/);
    expect(meta.metrics.map((m) => [m.id, m.value, m.unit, m.currency, m.state])).toEqual([
      ['dr:donors', 3, 'count', null, 'partial'],
      ['dr:gifts', 4, 'count', null, 'complete'],
      ['dr:total', 1800, 'money', 'USD', 'complete'],
      ['dr:average', 450, 'money', 'USD', 'complete'],
      ['dr:first-time', 1, 'count', null, 'partial'],
      ['dr:returning', 1, 'count', null, 'partial'],
    ]);
    for (const m of meta.metrics) {
      expect(m.provenance.formula.length).toBeGreaterThan(20);
      expect(m.provenance.sources).toEqual([
        { label: 'Recorded gifts', kind: 'workspace', rowCount: 5 },
      ]);
      expect(m.sourceIds).toEqual(['read:donations']);
    }
    expect(meta.sources).toEqual([
      expect.objectContaining({
        id: 'read:donations',
        recordId: 'donations',
        dateField: 'received_date',
        state: 'complete',
        value: { rows: 5 },
      }),
    ]);
    const tables = built.doc!.content.filter((n) => n.type === 'table');
    expect(tables).toHaveLength(1);
    const byDonor = texts(tables[0]);
    expect(byDonor).toContain('Bo Chen');
    expect(byDonor).toContain('1,200.00');
    expect(byDonor).toContain('Anonymous');
    expect(byDonor).toContain('100.00');
    expect(byDonor).toContain('Noncash (USD)');
    expect(built.issues).toEqual([
      '1 gift in 2026 carries no donor name; the "Anonymous" and "Name not recorded" rows hold it.',
    ]);
    expect(texts(built.doc!.content).includes('Sources and gaps')).toBe(true);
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

  it('rolls anonymous gifts into one row and lets no email address reach any node or metric', () => {
    const built = buildDonorRelationsSnapshot(request());
    const table = built.doc!.content.find((n) => n.type === 'table')!;
    const rows = table.content!.slice(1).map((row) => texts(row.content![0]));
    expect(rows.filter((cell) => cell.includes('Anonymous'))).toHaveLength(1);
    expect(texts(built.doc!.content)).not.toContain('@');
    expect(texts(built.doc!.attrs.reporting.metrics)).not.toContain('@');
    expect(texts(built.doc!.content)).not.toContain('Eli Fox');
  });

  it('turns an undated gift into a material gap that makes the source and every figure partial', () => {
    const built = buildDonorRelationsSnapshot(
      request({ donations: [...donations, gift({ donor_name: 'Gus Hale', amount: 999 })] }),
    );
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.sources[0].state).toBe('partial');
    expect(meta.metrics.every((m) => m.state === 'partial')).toBe(true);
    const total = meta.metrics.find((m) => m.id === 'dr:total')!;
    expect(total.value).toBe(1800);
    expect(total.provenance.gaps).toEqual([
      expect.objectContaining({
        severity: 'material',
        statement: expect.stringMatching(
          /1 gift carries neither a received date nor a created date/,
        ),
      }),
    ]);
    expect(built.issues[0]).toMatch(/could not be placed in a year/);
  });

  it('says when a year has no gifts, when the table was cut, and refuses invalid inputs without throwing', () => {
    const none = buildDonorRelationsSnapshot(request({ donations: [] }));
    expect(none.doc).not.toBeNull();
    expect(none.doc!.content.some((n) => n.type === 'table')).toBe(false);
    expect(texts(none.doc!.content)).toContain('No gifts were recorded for 2026.');
    expect(none.issues).toEqual(['No gifts were recorded for 2026.']);

    const many = Array.from({ length: DONOR_TABLE_CAP + 3 }, (_, i) =>
      gift({
        donor_id: `d${i}`,
        donor_name: `Donor ${i}`,
        amount: i + 1,
        received_date: '2026-02-02',
      }),
    );
    const cut = buildDonorRelationsSnapshot(request({ donations: many }));
    const table = cut.doc!.content.find((n) => n.type === 'table')!;
    expect(table.content).toHaveLength(DONOR_TABLE_CAP + 1);
    expect(cut.issues).toContain(
      `The donor table lists the top ${DONOR_TABLE_CAP} of ${DONOR_TABLE_CAP + 3} donors by total; the figures above count every donor.`,
    );

    const missing = request();
    missing.setup.preparer = '';
    expect(buildDonorRelationsSnapshot(missing).issues[0]).toBe(
      'The report preparer is not selected.',
    );
    const invalid = request();
    invalid.setup.confirmedAt = 'not a date';
    const refused = buildDonorRelationsSnapshot(invalid);
    expect(refused.doc).toBeNull();
    expect(refused.issues.length).toBeGreaterThan(0);
  });
});
