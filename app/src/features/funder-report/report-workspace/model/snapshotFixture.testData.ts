import type { GrantReportDataset, GrantReportLoadResult } from '@api';
import type { ReportMetadata, ReportTemplateSnapshot } from '@features/artifacts';

export const artifactId = '10000000-0000-4000-8000-000000000001';
export const observedAt = '2026-04-02T12:00:00Z';
export const template: ReportTemplateSnapshot = {
  id: 'internal-management',
  version: '1',
  issuer: 'Example nonprofit',
  jurisdiction: 'US',
  framework: 'Internal management draft',
  effectiveDate: '2026-01-01',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization: 'Recipient requirements are unselected.',
};
export const brand: ReportMetadata['brand'] = {
  theme: {
    orgName: 'Example nonprofit',
    logoUrl: null,
    accent: '#137C4B',
    accentInk: '#106A40',
    fontHeading: 'Liberation Sans',
    fontBody: 'Liberation Sans',
    ground: '#FFFFFF',
    ink: '#202020',
  },
  logo: { state: 'missing', sourceUrl: null, sha256: null, dataUrl: null },
  fontStatus: 'fallback',
};
export function setup() {
  return {
    nonprofitId: 'org-1',
    grantId: 'grant-1',
    organizationName: 'Example nonprofit',
    periodStart: '2026-01-01',
    periodEnd: '2026-03-31',
    recipient: 'Example foundation',
    preparer: 'Finance staff',
    reviewer: 'Board reviewer',
    dueOn: '2026-04-15',
    actorId: 'actor-1',
    confirmedAt: observedAt,
    currency: 'EUR',
    singleCurrencyConfirmed: true,
    recipientRequirementsConfirmed: false,
    template: structuredClone(template),
    narrative: { activities: 'We completed the scheduled workshops.', challenges: '' },
  };
}
export function dataset(): GrantReportDataset {
  return {
    nonprofitId: 'org-1',
    grantId: 'grant-1',
    grant: {
      id: 'grant-1',
      nonprofit_id: 'org-1',
      title: 'Learning grant',
      grant_name: null,
      funder_name: 'Example foundation',
      project_period_start: '2026-01-01',
      project_period_end: '2026-12-31',
    },
    allocations: [
      {
        id: 'a1',
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        program_id: 'p1',
        allocated_amount: 100.5,
        status: 'approved',
        time_window_start: '2026-01-01',
        time_window_end: '2026-12-31',
      },
      {
        id: 'a2',
        nonprofit_id: 'org-1',
        grant_id: 'grant-2',
        program_id: 'p1',
        allocated_amount: 900,
        status: 'approved',
        time_window_start: null,
        time_window_end: null,
      },
      {
        id: 'a3',
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        program_id: 'p2',
        allocated_amount: 300,
        status: 'proposed',
        time_window_start: null,
        time_window_end: null,
      },
    ],
    transactions: [
      {
        id: 't1',
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        allocation_id: 'a1',
        program_id: 'p1',
        transaction_date: '2026-02-01',
        amount: 10.25,
        transaction_type: 'expense',
      },
      {
        id: 't2',
        nonprofit_id: 'org-1',
        grant_id: 'grant-2',
        allocation_id: 'a2',
        program_id: 'p1',
        transaction_date: '2026-02-01',
        amount: 700,
        transaction_type: 'expense',
      },
      {
        id: 't3',
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        allocation_id: 'a1',
        program_id: 'p1',
        transaction_date: '2026-04-01',
        amount: 50,
        transaction_type: 'expense',
      },
      {
        id: 't4',
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        allocation_id: 'a1',
        program_id: 'p1',
        transaction_date: '2026-03-31',
        amount: 0,
        transaction_type: 'expense',
      },
    ],
    programs: [
      { id: 'p1', nonprofit_id: 'org-1', name: 'Learning' },
      { id: 'p2', nonprofit_id: 'org-1', name: 'Other program' },
    ],
    outcomes: [
      {
        id: 'o1',
        nonprofit_id: 'org-1',
        program_id: 'p1',
        metric_name: 'Workshop hours',
        metric_target: 3.5,
        metric_achieved: 2.75,
        metric_unit: 'hours',
        measurement_period: '[2026-01-01,2026-04-01)',
        source_attribution: 'workspace',
        notes: 'Private notes must not be copied.',
      },
      {
        id: 'o2',
        nonprofit_id: 'org-1',
        program_id: 'p2',
        metric_name: 'Unfunded outcome',
        metric_target: 99,
        metric_achieved: 99,
        metric_unit: 'count',
        measurement_period: '[2026-01-01,2026-04-01)',
        source_attribution: 'workspace',
        notes: null,
      },
    ],
    allocationRead: 'complete',
    transactionRead: 'complete',
    programRead: 'complete',
    outcomeRead: 'complete',
  };
}
export function loaded(data = dataset()): GrantReportLoadResult {
  return {
    status: 'complete',
    data,
    error: null,
    reads: Object.fromEntries(
      ['allocations', 'transactions', 'programs', 'outcomes'].map((key) => {
        const count = data[key as 'allocations' | 'transactions' | 'programs' | 'outcomes'].length;
        return [key, { status: 'complete', rows: count, count, pages: 1, error: null }];
      }),
    ),
    observation: {
      startedAt: '2026-04-02T11:59:50Z',
      finishedAt: observedAt,
      consistency: 'independent-pages',
    },
  };
}
