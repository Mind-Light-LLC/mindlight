/**
 * Citation-grounded sample card projections for all 8 Charities (Nonprofit) workspace tabs
 * inside the Mind Light Test Nonprofit discipline preview (`D-2026-10-06a`).
 * Zero `any`, zero em dashes.
 */
import type {
  StakeholderCardChartSpec,
  StakeholderCardResolvedData,
} from './stakeholderCardProjections';
import { CHARITY_OPS_SAMPLE_METRICS } from './testOrgSampleMetricsCharityOps';

const SYNC_ISO = '2026-12-06T18:30:00.000Z';

export function buildSampleMetric(params: {
  headlineValue: string;
  headlineUnit: string;
  subline: string;
  provenanceBadge: string;
  chart: StakeholderCardChartSpec;
  citationToken: string;
  tableName: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
}): StakeholderCardResolvedData {
  return {
    isEmpty: false,
    headlineValue: params.headlineValue,
    headlineUnit: params.headlineUnit,
    subline: params.subline,
    provenanceBadge: params.provenanceBadge,
    chart: params.chart,
    citation: {
      citationToken: params.citationToken,
      tableName: params.tableName,
      syncedAtIso: SYNC_ISO,
      fields: params.fields,
    },
    stagedShiftHold: null,
    activePassAllowance: null,
  };
}

export const GOVERNANCE_SAMPLE_METRICS: Readonly<Record<string, StakeholderCardResolvedData>> = {
  'charity-daily-cash-pulse': buildSampleMetric({
    headlineValue: '$268.4K',
    headlineUnit: '7.4 mo runway',
    subline: 'Plaid live balance reconciled this morning; +$14.2K vs 30 days ago',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'sparkline',
      ariaLabel: '30-day operating cash ($K)',
      points: [254, 259, 263, 268],
    },
    citationToken: 'plaid_daily:operating-checking',
    tableName: 'financial_transactions',
    fields: [{ label: 'Bank feed', value: 'Plaid Live Sync (06:00 PT)' }],
  }),
  'charity-next-deadline': buildSampleMetric({
    headlineValue: 'Jan 15',
    headlineUnit: 'Pac Horizon',
    subline: 'Pacific Horizon Renewal ($125K) 6/6 sections cited · CalFood closes Jan 20',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Renewal Readiness', current: 6, max: 6, formatted: '6/6 sections cited' }],
    },
    citationToken: 'deadline_watch:jan-2027',
    tableName: 'nonprofit_grant_applications',
    fields: [{ label: 'Days remaining', value: '39 days' }],
  }),
  'cash-position': buildSampleMetric({
    headlineValue: '$412,800',
    headlineUnit: '7.4 mo runway',
    subline: '$268,400 unrestricted cash + $144,400 restricted grant pools',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Operating vs restricted cash',
      slices: [
        { label: 'Unrestricted', value: 268400, displayValue: '$268,400' },
        { label: 'Restricted', value: 144400, displayValue: '$144,400' },
      ],
    },
    citationToken: 'plaid_qbo:mind-light-cash-2026q4',
    tableName: 'financial_transactions',
    fields: [{ label: 'Monthly burn', value: '$36,200 / mo' }],
  }),
  'charity-burn-pace': buildSampleMetric({
    headlineValue: '$36,200',
    headlineUnit: '2 uncoded',
    subline: '98.4% of Nov/Dec bank transactions categorized to program & fund',
    provenanceBadge: 'Verified ledger',
    chart: { kind: 'sparkline', ariaLabel: 'Monthly burn ($K)', points: [37.1, 36.8, 35.9, 36.2] },
    citationToken: 'burn_pace:fy26-q4',
    tableName: 'financial_transactions',
    fields: [{ label: 'Close readiness', value: '98.4% coded' }],
  }),
  'approve-bill': buildSampleMetric({
    headlineValue: '3 bills',
    headlineUnit: '$8,450 staged',
    subline: 'Coded to Alameda MLF-014 Sec 3; 0 disallowed items flagged',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Bay Cold Storage #418', current: 4200, max: 5000, formatted: '$4,200 (MLF-014)' },
        { label: 'Youth Literacy Kits', current: 2850, max: 3500, formatted: '$2,850 (Reading)' },
      ],
    },
    citationToken: 'bill_queue:mlf-014-sec3',
    tableName: 'governed_actions',
    fields: [{ label: 'Grant clause', value: 'Alameda MLF-014 Section 3' }],
  }),
  'restricted-funds': buildSampleMetric({
    headlineValue: '91%',
    headlineUnit: 'on-pace spend',
    subline: '4 active restricted awards; 1 pool expiring in 45 days',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Restricted grant spend-down vs budget',
      groups: [
        { label: 'MLF-14', primary: 82, secondary: 90 },
        { label: 'Read26', primary: 68, secondary: 72 },
        { label: 'CalFood', primary: 94, secondary: 95 },
      ],
    },
    citationToken: 'restricted_ledger:fy2026-q4',
    tableName: 'nonprofit_grants',
    fields: [{ label: 'Total restricted', value: '$144,400 remaining' }],
  }),
  'charity-bank-recon': buildSampleMetric({
    headlineValue: '100%',
    headlineUnit: '312 / 312',
    subline: 'Plaid bank clears tied 1:1 to QuickBooks general ledger through Nov 30',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Bank-to-GL Tie-Out', current: 312, max: 312, formatted: '$0 variance' }],
    },
    citationToken: 'bank_recon:qbo-nov30',
    tableName: 'financial_transactions',
    fields: [{ label: 'Unreconciled variance', value: '$0.00' }],
  }),
  'grant-search-fit': buildSampleMetric({
    headlineValue: '9 RFPs',
    headlineUnit: '94% top fit',
    subline: 'Matched to California community food & youth literacy (NTEE K31 / B20)',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'bars',
      ariaLabel: 'Matched RFP award sizes ($K)',
      groups: [
        { label: 'PacHor', primary: 125, secondary: 94 },
        { label: 'EastBay', primary: 75, secondary: 91 },
        { label: 'CA-Feed', primary: 150, secondary: 89 },
      ],
    },
    citationToken: 'grant_fit:ca-ntee-k31',
    tableName: 'grant_opportunities',
    fields: [{ label: 'Top match', value: 'Pacific Horizon Community Resilience ($125K)' }],
  }),
  'grant-pipeline': buildSampleMetric({
    headlineValue: '4 drafts',
    headlineUnit: '100% cited',
    subline: 'Every narrative claim linked to FY25 Form 990 and verified pantry counts',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Pacific Horizon Renewal', current: 6, max: 6, formatted: '6/6 sections cited' },
        { label: 'Alameda Youth Reading LOI', current: 4, max: 5, formatted: '4/5 sections cited' },
      ],
    },
    citationToken: 'grant_draft:pac-horizon-2026',
    tableName: 'nonprofit_grant_applications',
    fields: [{ label: 'Uncited claims', value: '0 (verified by cite-or-strip)' }],
  }),
  'grant-report-prep': buildSampleMetric({
    headlineValue: 'Q4 Ready',
    headlineUnit: '2 reports',
    subline: '1,420 households served reconciled against $64,200 Q4 drawdowns',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Verified households served',
      points: [1120, 1240, 1315, 1420],
    },
    citationToken: 'funder_report:q4-mlf014',
    tableName: 'nonprofit_grants',
    fields: [{ label: 'Client PII', value: 'Stripped (aggregate receipt only)' }],
  }),
  'charity-grant-calendar': buildSampleMetric({
    headlineValue: '5 dates',
    headlineUnit: 'next 60d',
    subline: '2 renewals (Jan 15, Feb 1), 2 Q4 reports (Jan 20), 1 LOI window (Feb 15)',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'bars',
      ariaLabel: 'Deadlines by month',
      groups: [
        { label: 'Dec', primary: 1, secondary: 1 },
        { label: 'Jan', primary: 2, secondary: 2 },
        { label: 'Feb', primary: 2, secondary: 2 },
      ],
    },
    citationToken: 'grant_cal:60d-window',
    tableName: 'nonprofit_grant_applications',
    fields: [{ label: 'Overdue obligations', value: '0' }],
  }),
  'recent-gifts': buildSampleMetric({
    headlineValue: '42 donors',
    headlineUnit: '$68,500 Q4',
    subline: '11 employer-match eligible gifts + 6 LYBUNT major-gift prospects',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Monthly donor giving ($K)',
      groups: [
        { label: 'Sep', primary: 14, secondary: 11 },
        { label: 'Oct', primary: 19, secondary: 15 },
        { label: 'Nov', primary: 35, secondary: 28 },
      ],
    },
    citationToken: 'crm_gifts:givebutter-stripe-q4',
    tableName: 'donations',
    fields: [{ label: 'Repeat retention', value: '74% YoY' }],
  }),
  'thank-you-receipts': buildSampleMetric({
    headlineValue: '5 staged',
    headlineUnit: '< 19h SLA',
    subline: 'IRS Pub 1771 501(c)(3) acknowledgments staged within 48-hour window',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Sent within 48h (Q4)', current: 37, max: 42, formatted: '37 sent' },
        { label: 'Staged for sign-off', current: 5, max: 42, formatted: '5 ready now' },
      ],
    },
    citationToken: 'receipts_sla:irs-pub-1771',
    tableName: 'donations',
    fields: [{ label: 'Median turnaround', value: '18.4 hours' }],
  }),
  'charity-lybunt-recovery': buildSampleMetric({
    headlineValue: '6 donors',
    headlineUnit: '$14.2K prior',
    subline: 'Personalized year-end stewardship notes staged referencing FY25 impact',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Staged LYBUNT Notes', current: 6, max: 6, formatted: '6 ready for ED review' },
      ],
    },
    citationToken: 'lybunt_cohort:fy25-fy26',
    tableName: 'donor_profiles',
    fields: [{ label: 'Prior-year total', value: '$14,200 across 6 households' }],
  }),
  'charity-match-capture': buildSampleMetric({
    headlineValue: '$4,800',
    headlineUnit: '11 eligible',
    subline: '1-click employer CSR match packets ready to relay to donor workplaces',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Captured corporate match ($K)',
      points: [1.8, 2.6, 3.4, 4.8],
    },
    citationToken: 'match_capture:q4-eligible',
    tableName: 'donations',
    fields: [{ label: 'Top matching employer', value: 'Bay Area Civic Partners CSR' }],
  }),
  ...CHARITY_OPS_SAMPLE_METRICS,
};
