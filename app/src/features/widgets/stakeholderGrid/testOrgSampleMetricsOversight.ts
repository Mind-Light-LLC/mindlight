/**
 * Citation-grounded sample card projections for all 6 Board Member workspace tabs
 * (`Board Overview`, `Cash & Runway`, `990 & Audit`, `Committees`, `Resolutions`,
 * `Fiduciary Log`) on the Mind Light Test Nonprofit (`D-2026-10-06a`).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { buildSampleMetric } from './testOrgSampleMetricsGovernance';

export const OVERSIGHT_SAMPLE_METRICS: Readonly<Record<string, StakeholderCardResolvedData>> = {
  'board-runway-kpi': buildSampleMetric({
    headlineValue: '7.4 mo',
    headlineUnit: '+1.3 mo YoY',
    subline: '$268,400 unrestricted operating cash against $36,200/mo trailing burn',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Operating runway months',
      points: [6.1, 6.5, 6.9, 7.4],
    },
    citationToken: 'board_runway:kpi-q4',
    tableName: 'org_assertions',
    fields: [{ label: 'Board minimum floor', value: '3.0 months (247% covered)' }],
  }),
  'board-990-ratio-kpi': buildSampleMetric({
    headlineValue: '84.2%',
    headlineUnit: 'Program IX',
    subline: 'Exceeds 80% board target; Admin at 9.6% and Fundraising at 6.2%',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Program vs overhead ratio',
      slices: [
        { label: 'Program', value: 842, displayValue: '84.2%' },
        { label: 'Overhead', value: 158, displayValue: '15.8%' },
      ],
    },
    citationToken: 'board_990_kpi:part9',
    tableName: 'org_assertions',
    fields: [{ label: 'Watchdog benchmark', value: 'Top quartile (>80% program)' }],
  }),
  'risk-exceptions': buildSampleMetric({
    headlineValue: '0 disallowed',
    headlineUnit: '1 watch item',
    subline: 'CalFood tranche closes in 45 days; zero restricted covenant violations',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Grant clause compliance', current: 14, max: 14, formatted: '14/14 clean' },
        { label: 'Expiring pool alert', current: 1, max: 4, formatted: 'CalFood Jan 20' },
      ],
    },
    citationToken: 'board_risk:covenant-watch-2026q4',
    tableName: 'governed_actions',
    fields: [{ label: 'Disallowed expenses', value: '$0 across all restricted pools' }],
  }),
  'board-reserve-floor': buildSampleMetric({
    headlineValue: '+$159.8K',
    headlineUnit: 'above floor',
    subline: '$268,400 unrestricted cash vs $108,600 board-mandated 90-day reserve floor',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: '90-Day Operating Reserve', current: 268, max: 268, formatted: '2.47x floor' },
      ],
    },
    citationToken: 'board_reserve:policy-90d',
    tableName: 'org_assertions',
    fields: [{ label: '90-day floor requirement', value: '$108,600' }],
  }),
  'board-restricted-covenants': buildSampleMetric({
    headlineValue: '$144.4K',
    headlineUnit: '4 ASC 958 pools',
    subline: 'Held strictly separate from operating cash; $64.2K released on Q4 milestones',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Restricted pools ($K)',
      groups: [
        { label: 'PacHor', primary: 61, secondary: 125 },
        { label: 'Read26', primary: 38, secondary: 75 },
        { label: 'CalFood', primary: 24, secondary: 80 },
        { label: 'Civic', primary: 21, secondary: 45 },
      ],
    },
    citationToken: 'board_asc958:net-assets',
    tableName: 'bilateral_workspace_grants',
    fields: [{ label: 'Borrowing from restricted', value: '$0 (zero commingling)' }],
  }),
  'review-form-ratios': buildSampleMetric({
    headlineValue: '84.2%',
    headlineUnit: 'program ratio',
    subline: 'Part IX split: 84.2% Program, 9.6% Mgmt & General, 6.2% Fundraising',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Form 990 Part IX functional expense split',
      slices: [
        { label: 'Program Services', value: 842, displayValue: '84.2%' },
        { label: 'Mgmt & General', value: 96, displayValue: '9.6%' },
        { label: 'Fundraising', value: 62, displayValue: '6.2%' },
      ],
    },
    citationToken: 'form990_part9:fy2025-draft',
    tableName: 'org_assertions',
    fields: [{ label: 'Schedule O narrative', value: 'Grounded in verified ledger' }],
  }),
  'board-public-support-test': buildSampleMetric({
    headlineValue: '78.4%',
    headlineUnit: 'passes 33.3%',
    subline: '5-year Schedule A public support ratio clears 33.3% threshold by +45.1 pts',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'sparkline',
      ariaLabel: '5-year public support (%)',
      points: [72.1, 74.8, 76.5, 78.4],
    },
    citationToken: 'board_sched_a:public-support',
    tableName: 'org_assertions',
    fields: [{ label: '2% tipping risk', value: 'None (diversified donor base)' }],
  }),
  'board-ab488-standing': buildSampleMetric({
    headlineValue: 'Active',
    headlineUnit: 'CA AG + IRS',
    subline: 'CA AB 488 Good Standing, AG RRF-1, FTB 199, and SOS SI-100 all current',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'California AG RRF-1 / AB 488', current: 1, max: 1, formatted: 'Current' },
        { label: 'IRS Pub 78 & BMF 501(c)(3)', current: 1, max: 1, formatted: 'Current' },
      ],
    },
    citationToken: 'board_ab488:registry-2026',
    tableName: 'org_assertions',
    fields: [{ label: 'Next RRF-1 renewal', value: 'May 15, 2027' }],
  }),
  'sign-finance-packet': buildSampleMetric({
    headlineValue: 'Q4 Packet',
    headlineUnit: 'Ready to sign',
    subline: 'Reconciled Plaid cash + QBO trial balance staged by ED for Treasurer review',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Unrestricted runway trend',
      points: [6.1, 6.5, 6.9, 7.4],
    },
    citationToken: 'finance_packet:board-2026q4',
    tableName: 'governed_actions',
    fields: [{ label: 'Authority gate', value: 'Human-Only Treasurer sign-off' }],
  }),
  'board-audit-committee-docket': buildSampleMetric({
    headlineValue: '18 / 18',
    headlineUnit: 'PBC items',
    subline: 'FY2025 independent CPA audit PBC checklist complete; 0 material weaknesses',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Auditor PBC Schedule', current: 18, max: 18, formatted: '18/18 uploaded' }],
    },
    citationToken: 'board_audit_cpa:pbc-fy25',
    tableName: 'org_assertions',
    fields: [{ label: 'Management letter', value: 'Unmodified clean opinion draft' }],
  }),
  'board-exec-comp-review': buildSampleMetric({
    headlineValue: 'IRC 4958',
    headlineUnit: 'Safe harbor',
    subline: 'Comparability benchmarks (CA sub-$2M food/youth orgs) archived with recusal log',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Rebuttable Presumption Steps', current: 3, max: 3, formatted: '3/3 met' }],
    },
    citationToken: 'board_comp:irc4958-fy26',
    tableName: 'governed_actions',
    fields: [{ label: 'ED recusal recorded', value: 'Yes (minute item 4.2)' }],
  }),
  'board-approvals': buildSampleMetric({
    headlineValue: '2 staged',
    headlineUnit: 'resolutions',
    subline: 'FY2027 Operating Budget ($890K) and Updated Bank Signatory Resolution',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Res 2026-08: FY27 Budget', current: 5, max: 7, formatted: '5/7 votes recorded' },
        {
          label: 'Res 2026-09: Audit Engage',
          current: 7,
          max: 7,
          formatted: 'Adopted unanimously',
        },
      ],
    },
    citationToken: 'board_resolutions:2026-q4',
    tableName: 'governed_actions',
    fields: [{ label: 'Quorum status', value: '5 of 7 directors voting' }],
  }),
  'board-quorum-tracker': buildSampleMetric({
    headlineValue: '71.4%',
    headlineUnit: '5 / 7 voted',
    subline: 'Clears 50%+1 bylaw quorum threshold; 2 iMessage reminders sent',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'donut',
      ariaLabel: 'Board quorum voting progress',
      slices: [
        { label: 'Votes Cast', value: 5, displayValue: '5 directors' },
        { label: 'Pending', value: 2, displayValue: '2 directors' },
      ],
    },
    citationToken: 'board_quorum:res-2026-08',
    tableName: 'governed_actions',
    fields: [{ label: 'Bylaw quorum minimum', value: '4 of 7 directors' }],
  }),
  'board-signed-minutes-vault': buildSampleMetric({
    headlineValue: '12 packets',
    headlineUnit: 'SHA-256 sealed',
    subline: 'FY2024-2026 signed board minutes, bylaws, and articles indexed for funders',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Archived board packets by year',
      groups: [
        { label: 'FY24', primary: 4, secondary: 4 },
        { label: 'FY25', primary: 4, secondary: 4 },
        { label: 'FY26', primary: 4, secondary: 4 },
      ],
    },
    citationToken: 'board_minutes_vault:fy24-26',
    tableName: 'phil_governance_events',
    fields: [{ label: 'Secretary attestation', value: 'Signed & timestamped' }],
  }),
  'inspect-audit-log': buildSampleMetric({
    headlineValue: '128 entries',
    headlineUnit: 'append-only',
    subline: 'Zero UPDATE or DELETE permissions; cryptographic hash chain verified',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Immutable governance events by quarter',
      groups: [
        { label: 'Q1', primary: 26, secondary: 26 },
        { label: 'Q2', primary: 31, secondary: 31 },
        { label: 'Q3', primary: 34, secondary: 34 },
        { label: 'Q4', primary: 37, secondary: 37 },
      ],
    },
    citationToken: 'audit_ledger:sha256-chain-q4',
    tableName: 'phil_governance_events',
    fields: [{ label: 'RLS policy', value: 'INSERT + SELECT only (immutable)' }],
  }),
  'board-conflict-disclosures': buildSampleMetric({
    headlineValue: '7 / 7',
    headlineUnit: 'COI signed',
    subline: '100% of officers & directors completed Form 990 Part VI Line 12 disclosures',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Annual COI & Whistleblower', current: 7, max: 7, formatted: '7/7 signed' }],
    },
    citationToken: 'board_coi:fy2026',
    tableName: 'org_assertions',
    fields: [{ label: 'Related-party transactions', value: '0 disclosed' }],
  }),
  'board-signatory-matrix': buildSampleMetric({
    headlineValue: '2 signers',
    headlineUnit: '>$10K dual',
    subline: 'ED + Board Treasurer dual-approval enforced on wires & checks over $10,000',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Dual-Control Thresholds', current: 3, max: 3, formatted: 'Active on 3 accounts' },
      ],
    },
    citationToken: 'board_signatories:bank-res',
    tableName: 'governed_actions',
    fields: [{ label: 'Single-signer cap', value: '$10,000.00' }],
  }),
};
