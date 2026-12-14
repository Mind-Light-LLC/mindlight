import { describe, expect, it } from 'vitest';
import { validateSavedReport, type ReportMetadata } from '@features/artifacts';
import { buildGrantPipelineSnapshot } from './buildGrantPipelineSnapshot';
import type { GrantRecord } from './grantPipelineModel';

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
const grant = (over: Partial<GrantRecord> & { id: string; title: string }): GrantRecord => ({
  funder: 'A Foundation',
  status: 'drafting',
  deadline: null,
  amountRequested: 10_000,
  programId: null,
  updatedAt: '2026-09-01T12:00:00Z',
  ...over,
});
const request = () => ({
  artifactId: '11111111-1111-4111-8111-111111111111',
  grants: [
    grant({ id: 'g-late', title: 'Late one', status: 'submitted', deadline: '2026-09-01' }),
    grant({ id: 'g-soon', title: 'Soon one', deadline: '2026-10-02', programId: 'p1' }),
    grant({ id: 'g-none', title: 'Undated one', status: 'pending', amountRequested: 2_500 }),
    grant({ id: 'g-won', title: 'Won one', status: 'awarded', deadline: '2026-03-01' }),
    grant({ id: 'g-lost', title: 'Lost one', status: 'declined', deadline: '2026-05-01' }),
  ],
  programNames: { p1: 'Meals' },
  brand,
  setup: {
    nonprofitId: 'org-1',
    organizationName: 'Riverbend Community Kitchen',
    actorId: 'staff-1',
    asOf: '2026-09-22',
    recipient: 'Board of Directors',
    preparer: 'A. Rivera, Finance Manager',
    reviewer: 'M. Okafor, Treasurer',
    confirmedAt: '2026-09-22T15:00:00.000Z',
    currency: 'USD',
  },
});

describe('buildGrantPipelineSnapshot', () => {
  it('builds a valid saved report with six figures, both tables and the gaps', () => {
    const built = buildGrantPipelineSnapshot(request());
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.title).toBe('Grant pipeline, as of September 22, 2026');
    expect(meta.scope).toMatchObject({
      reportFamily: 'grant-pipeline',
      periodStart: '2026-01-01',
      periodEnd: '2026-09-22',
      recipient: 'Board of Directors',
      preparer: 'A. Rivera, Finance Manager',
    });
    expect(meta.template.id).toBe('mind-light-grant-pipeline-status');
    expect(meta.template.framework).toMatch(/no awarded amount/);
    expect(meta.metrics.map((m) => [m.id, m.value, m.unit, m.state])).toEqual([
      ['gp:open-count', 3, 'count', 'partial'],
      ['gp:open-requested', 22_500, 'money', 'partial'],
      ['gp:awarded-count', 1, 'count', 'complete'],
      ['gp:closed-count', 1, 'count', 'complete'],
      ['gp:next-deadline-days', 10, 'days', 'partial'],
      ['gp:overdue-count', 1, 'count', 'complete'],
    ]);
    for (const metric of meta.metrics) {
      expect(metric.provenance.formula.length).toBeGreaterThan(10);
      expect(metric.provenance.sources).toEqual([
        { label: 'Grants recorded in the workspace', kind: 'workspace', rowCount: 5 },
      ]);
    }
    expect(meta.sources.map((s) => [s.id, s.recordId, s.state])).toEqual([
      ['read:grants', 'nonprofit_grants', 'complete'],
      ['read:programs', 'nonprofit_programs', 'complete'],
    ]);
    const openCount = meta.metrics.find((m) => m.id === 'gp:open-count')!;
    expect(openCount.provenance.gaps.map((g) => [g.severity, g.statement])).toEqual([
      [
        'material',
        '1 open grant has a deadline before 2026-09-22 and no decision recorded: Late one.',
      ],
      ['material', '1 open grant carries no deadline: Undated one.'],
    ]);
    expect(meta.metrics.find((m) => m.id === 'gp:awarded-count')!.provenance.gaps).toHaveLength(2);
    const tables = built.doc!.content.filter((n) => n.type === 'table');
    expect(tables).toHaveLength(2);
    const byStatus = JSON.stringify(tables[0]);
    expect(byStatus).toContain('Submitted');
    expect(byStatus).toContain('All grants');
    expect(byStatus).toContain('42,500.00');
    const pipeline = JSON.stringify(tables[1]);
    expect(pipeline).toContain('"Won one"');
    expect(pipeline).toContain('"Meals"');
    expect(pipeline).toContain('"-21"');
    expect(pipeline.indexOf('Undated one')).toBeGreaterThan(pipeline.indexOf('Soon one'));
    expect(built.issues).toEqual([
      '1 open grant has a deadline before 2026-09-22 and no decision recorded: Late one. Record the outcome or the new deadline.',
      '1 open grant carries no deadline and sorts last: Undated one.',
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

  it('leaves the next deadline null with a gap when no open deadline is ahead, and says when nothing is recorded', () => {
    const input = request();
    input.grants = [];
    const built = buildGrantPipelineSnapshot(input);
    expect(built.doc).not.toBeNull();
    const meta = built.doc!.attrs.reporting;
    expect(meta.metrics.find((m) => m.id === 'gp:next-deadline-days')).toMatchObject({
      value: null,
      state: 'missing',
    });
    expect(JSON.stringify(meta.metrics)).toContain('No open grant carries a deadline on or after');
    expect(JSON.stringify(built.doc!.content)).toContain(
      'No grants are recorded in the workspace.',
    );
    expect(built.issues).toEqual(['No grants are recorded in the workspace.']);
  });

  it('names the people the setup lacks and refuses invalid inputs without throwing', () => {
    const input = request();
    input.setup.preparer = '';
    expect(buildGrantPipelineSnapshot(input).issues[0]).toBe(
      'The report preparer is not selected.',
    );
    const invalid = request();
    invalid.setup.confirmedAt = 'not a date';
    const refused = buildGrantPipelineSnapshot(invalid);
    expect(refused.doc).toBeNull();
    expect(refused.issues.length).toBeGreaterThan(0);
  });
});
