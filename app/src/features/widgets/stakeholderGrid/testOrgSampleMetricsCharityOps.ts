/**
 * Sample card projections for Charities Programs, Events, Compliance, and Team tabs.
 * Extracted to keep `testOrgSampleMetricsGovernance.ts` well below 300 lines.
 * Zero `any`, zero em dashes.
 */
import type {
  StakeholderCardChartSpec,
  StakeholderCardResolvedData,
} from './stakeholderCardProjections';

const SYNC_ISO = '2026-12-06T18:30:00.000Z';

function buildOpsMetric(params: {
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

export const CHARITY_OPS_SAMPLE_METRICS: Readonly<Record<string, StakeholderCardResolvedData>> = {
  'program-roster': buildOpsMetric({
    headlineValue: '1,420',
    headlineUnit: 'households',
    subline: '3,840 pantry baskets + 610 youth reading lab sessions logged',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'bars',
      ariaLabel: 'Program service volume',
      groups: [
        { label: 'Pantry', primary: 960, secondary: 900 },
        { label: 'Reading', primary: 310, secondary: 280 },
        { label: 'Utility', primary: 150, secondary: 140 },
      ],
    },
    citationToken: 'program_logs:fy26-q4',
    tableName: 'nonprofit_programs',
    fields: [{ label: 'Cold-storage compliance', value: '100% pass (38°F logged)' }],
  }),
  'charity-intake-velocity': buildOpsMetric({
    headlineValue: '89%',
    headlineUnit: 'Wallet QR',
    subline: '1,264 households checked in via Apple Wallet Pass (zero paper clipboards)',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Express QR check-in share (%)',
      points: [62, 74, 83, 89],
    },
    citationToken: 'qr_intake:express-bay',
    tableName: 'program_enrollments',
    fields: [{ label: 'Median check-in time', value: '4.2 seconds' }],
  }),
  'charity-cold-chain-checks': buildOpsMetric({
    headlineValue: '37.8°F',
    headlineUnit: '90 / 90 logs',
    subline: 'Walk-in cooler & freezer temperatures verified twice daily via iMessage',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: '90-Day Cold-Chain Compliance', current: 90, max: 90, formatted: '100% in range' },
      ],
    },
    citationToken: 'cold_chain:oakland-bay2',
    tableName: 'org_assertions',
    fields: [{ label: 'Safe range', value: '34°F to 40°F' }],
  }),
  'publish-shifts': buildOpsMetric({
    headlineValue: '6 shifts',
    headlineUnit: '84 / 96 filled',
    subline: 'Synced to Supporter Wallet Passes and Bay Area Civic Partners CSR',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Sat Pantry Sorting', current: 28, max: 30, formatted: '28/30 spots' },
        { label: 'Youth Reading Mentors', current: 18, max: 20, formatted: '18/20 spots' },
      ],
    },
    citationToken: 'volunteer_shifts:dec-2026',
    tableName: 'events',
    fields: [{ label: 'Corporate group holds', value: '14 spots held' }],
  }),
  'charity-event-rsvps': buildOpsMetric({
    headlineValue: '164 RSVPs',
    headlineUnit: '$28.5K gross',
    subline: 'Winter Community Supper · FMV $35/ticket split calculated on all receipts',
    provenanceBadge: 'Verified ledger',
    chart: { kind: 'sparkline', ariaLabel: 'Cumulative event RSVPs', points: [48, 92, 134, 164] },
    citationToken: 'event_rsvps:winter-supper',
    tableName: 'events',
    fields: [{ label: 'IRS FMV disclosure', value: '$35 goods/services auto-applied' }],
  }),
  'charity-qr-checkin-live': buildOpsMetric({
    headlineValue: '384 hrs',
    headlineUnit: 'QR verified',
    subline: 'Volunteer hours verified on-site and relayed to supporter VTO transcripts',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Monthly QR volunteer hours',
      groups: [
        { label: 'Oct', primary: 118, secondary: 110 },
        { label: 'Nov', primary: 132, secondary: 120 },
        { label: 'Dec', primary: 134, secondary: 125 },
      ],
    },
    citationToken: 'vol_qr_hours:q4',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Unverified manual entries', value: '0' }],
  }),
  'charity-corp-group-requests': buildOpsMetric({
    headlineValue: '2 groups',
    headlineUnit: '$5,500 match',
    subline: 'Bay Area Civic Partners (14 spots + $3,500) & Harbor Tech (8 spots + $2,000)',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Bay Area Civic Partners', current: 14, max: 15, formatted: '14 spots ($3.5K)' },
      ],
    },
    citationToken: 'corp_group_holds:dec26',
    tableName: 'team_volunteer_shift_holds',
    fields: [{ label: 'AB 488 status shared', value: 'Verified good standing' }],
  }),
  'track-filings': buildOpsMetric({
    headlineValue: 'Current',
    headlineUnit: '4 / 4 green',
    subline: 'IRS Form 990, CA AB 488 Good Standing, AG RRF-1, and SOS SI-100 verified',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'IRS Pub 78 + Form 990', current: 1, max: 1, formatted: 'Verified current' },
        { label: 'CA AB 488 + RRF-1', current: 1, max: 1, formatted: 'Good standing' },
      ],
    },
    citationToken: 'compliance_pack:ein-94-3910422',
    tableName: 'org_assertions',
    fields: [{ label: 'EIN', value: '94-3910422 (Active 501(c)(3))' }],
  }),
  'charity-990-part9-preview': buildOpsMetric({
    headlineValue: '84.2%',
    headlineUnit: 'Program IX',
    subline: 'Live functional split: 84.2% Program · 9.6% Admin · 6.2% Fundraising',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Part IX functional split',
      slices: [
        { label: 'Program', value: 842, displayValue: '84.2%' },
        { label: 'Mgmt & Gen', value: 96, displayValue: '9.6%' },
        { label: 'Fundraising', value: 62, displayValue: '6.2%' },
      ],
    },
    citationToken: 'part9_live:fy2026',
    tableName: 'org_assertions',
    fields: [{ label: 'Unmapped GL lines', value: '0' }],
  }),
  'charity-audit-hash-chain': buildOpsMetric({
    headlineValue: '128 rows',
    headlineUnit: 'immutable',
    subline: 'Every bill sign-off, grant edit, and outbound send sealed under append-only RLS',
    provenanceBadge: 'Verified ledger',
    chart: { kind: 'sparkline', ariaLabel: 'Sealed audit events', points: [26, 57, 91, 128] },
    citationToken: 'charity_audit_chain:q4',
    tableName: 'phil_governance_events',
    fields: [{ label: 'Mutation privileges', value: 'None (INSERT + SELECT only)' }],
  }),
  'charity-approver-matrix': buildOpsMetric({
    headlineValue: '4 gates',
    headlineUnit: 'dual-control',
    subline: 'Bills >$2.5K -> ED · >$10K -> Treasurer · Grants -> ED · 990 -> Officer',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Domain Approvers Assigned', current: 4, max: 4, formatted: '4/4 covered' }],
    },
    citationToken: 'approver_matrix:v1',
    tableName: 'governed_actions',
    fields: [{ label: 'Autonomous money writes', value: 'Disabled (Human-Only)' }],
  }),
  'charity-imessage-seats': buildOpsMetric({
    headlineValue: '5 phones',
    headlineUnit: 'verified SMS',
    subline: 'ED, Finance Lead, and 3 Site Coordinators paired for iMessage approvals',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Verified Mobile Seats', current: 5, max: 5, formatted: '5 active' }],
    },
    citationToken: 'imessage_seats:team',
    tableName: 'principal_memberships',
    fields: [{ label: 'PHI firewall on SMS', value: 'Active (blocks survivor PII)' }],
  }),
};
