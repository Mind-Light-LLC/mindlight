// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FunderReportModel } from '@lib/export/funderReport/model';
import { letterheadFrom } from '@lib/export/reportStandards';
import {
  buildFunderReportCanonicalDocument,
  buildGrantApplicationCanonicalDocument,
} from './builders';

function makeFunderReportModel(overrides: Partial<FunderReportModel> = {}): FunderReportModel {
  return {
    organizationName: 'Harbor Aid',
    funderName: 'Sierra Foundation',
    grantTitle: 'Youth Pantry Grant',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    periodLabel: 'Jan 1, 2026 to Dec 31, 2026',
    asOf: '2026-12-09T14:30:00Z',
    spendBasis: 'reporting-period',
    figures: [
      {
        key: 'awarded',
        label: 'Amount awarded',
        value: 50000,
        status: 'recorded',
        note: null,
      },
      {
        key: 'spent',
        label: 'Spent in reporting period',
        value: null,
        status: 'unrecorded',
        note: 'Pending close',
      },
      {
        key: 'remaining',
        label: 'Remaining balance',
        value: 30000,
        status: 'recorded',
        note: null,
      },
    ],
    outcomes: [
      {
        id: 'out-1',
        metricName: 'Meals served',
        unit: 'meals',
        target: 10000,
        achieved: 8500,
        percentOfTarget: 85.4,
        programName: 'Youth Pantry',
        attribution: 'Direct grant tally',
      },
      {
        id: 'out-2',
        metricName: 'Partner sites',
        unit: null,
        target: null,
        achieved: 4,
        percentOfTarget: null,
        programName: null,
        attribution: 'Organization-wide',
      },
    ],
    narrative: {
      activities: 'Opened two cold-storage hubs.\n\nTrained twelve pantry coordinators.',
      challenges: 'Winter storm delayed one rural delivery route.',
    },
    blocked: true,
    blockedLabels: ['Spent in reporting period'],
    ...overrides,
  };
}

describe('builders', () => {
  it('builds a funder progress report CanonicalDocument with outcomes table, narratives, and signers', () => {
    const letterhead = letterheadFrom({
      name: 'Harbor Aid',
      ein: '94-7654321',
      report_standards: {
        legalName: 'Harbor Community Aid, Inc.',
        preparer: { name: 'Maya Lin', title: 'Finance Director' },
        reviewer: { name: '   ', title: '' },
        signer: { name: 'David Cho', title: '   ' },
        footer: { draftWatermark: true },
      },
    });

    const doc = buildFunderReportCanonicalDocument(makeFunderReportModel(), letterhead);

    expect(doc.archetype).toBe('funder_progress_report');
    expect(doc.meta.preparedDate).toBe('2026-12-09');
    expect(doc.meta.zeroFingerprint).toBe(true);
    expect(doc.meta.includeVerificationSeal).toBe(false);
    expect(doc.meta.draftWatermark).toBe(true);
    expect(doc.workspaceDiagnostics.blockedLabels).toEqual(['Spent in reporting period']);
    expect(doc.workspaceDiagnostics.unrecordedFields).toEqual(['Spent in reporting period']);

    const tables = doc.blocks.filter((b) => b.kind === 'accounting_table');
    expect(tables.length).toBe(2);
    expect(tables[0]?.rows[0]?.cells).toEqual(['Amount awarded', 5000000]);
    expect(tables[0]?.rows[1]?.cells).toEqual(['Spent in reporting period', null]);
    expect(tables[0]?.rows[2]?.kind).toBe('total');
    expect(tables[0]?.rows[2]?.ruleBelow).toBe('double');

    expect(tables[1]?.rows[0]?.cells).toEqual(['Meals served (meals)', 10000, 8500, 85]);
    expect(tables[1]?.rows[0]?.note).toBe('Youth Pantry · Direct grant tally');
    expect(tables[1]?.rows[1]?.cells).toEqual(['Partner sites', null, 4, null]);
    expect(tables[1]?.rows[1]?.note).toBe('Organization-wide');

    const sig = doc.blocks.find((b) => b.kind === 'signature_certification');
    expect(sig?.signers).toEqual([
      { name: 'Maya Lin', title: 'Finance Director' },
      { name: 'David Cho', title: 'Authorized Representative' },
    ]);
  });

  it('renders honest empty placeholders when outcomes, narratives, and signers are absent', () => {
    const letterhead = letterheadFrom({ name: 'Harbor Aid' });
    const doc = buildFunderReportCanonicalDocument(
      makeFunderReportModel({
        outcomes: [],
        narrative: { activities: '', challenges: '' },
      }),
      letterhead,
      { attested: true, zeroFingerprint: false },
    );

    expect(doc.meta.draftWatermark).toBe(false);
    expect(doc.meta.zeroFingerprint).toBe(false);
    expect(doc.meta.includeVerificationSeal).toBe(true);
    expect(doc.blocks.some((b) => b.kind === 'signature_certification')).toBe(false);

    const paragraphs = doc.blocks.filter((b) => b.kind === 'paragraph');
    expect(
      paragraphs.some((p) =>
        p.runs.some((r) =>
          r.text.includes('No outcomes have been recorded against this grant yet'),
        ),
      ),
    ).toBe(true);
    expect(paragraphs.filter((p) => p.runs.some((r) => r.text === 'Not recorded.')).length).toBe(2);
  });

  it('re-exports buildGrantApplicationCanonicalDocument cleanly', () => {
    const result = buildGrantApplicationCanonicalDocument({
      title: 'Emergency Food Fund',
      preparedDate: '2026-12-09',
    });
    expect(result.document.archetype).toBe('full_grant_proposal');
  });
});
