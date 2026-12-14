/**
 * Citation-grounded sample card projections for Corporate shared exports and all 5
 * Donors & Volunteers workspace tabs (`My Giving`, `Volunteer Shifts`, `Tax Receipts`,
 * `Impact Updates`, `Wallet Pass`) on the Mind Light Test Nonprofit (`D-2026-10-06a`).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { buildSampleMetric } from './testOrgSampleMetricsGovernance';

export const PARTNER_SAMPLE_METRICS: Readonly<Record<string, StakeholderCardResolvedData>> = {
  'impact-proof-export': buildSampleMetric({
    headlineValue: '412 hrs',
    headlineUnit: '$84,500 matched',
    subline: 'Citation-backed ESG summary across 14 vetted Bay Area charities',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Quarterly CSR matched dollars ($K) and volunteer hours',
      groups: [
        { label: 'Q1', primary: 18, secondary: 84 },
        { label: 'Q2', primary: 21, secondary: 102 },
        { label: 'Q3', primary: 22, secondary: 108 },
        { label: 'Q4', primary: 24, secondary: 118 },
      ],
    },
    citationToken: 'csr_esg_proof:fy2026-q4',
    tableName: 'corporate_csr_policies',
    fields: [{ label: 'Verified employee hours', value: '412 QR-checked hours' }],
  }),
  'verify-charity-standing': buildSampleMetric({
    headlineValue: '14 / 14',
    headlineUnit: 'AB 488 verified',
    subline: 'Zero revoked or delinquent recipients in active employee matching batch',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'IRS Pub 78 Active 501(c)(3)', current: 14, max: 14, formatted: '14/14 pass' },
        { label: 'CA AG Registry Good Standing', current: 14, max: 14, formatted: '14/14 pass' },
      ],
    },
    citationToken: 'csr_vetting:ab488-batch-dec26',
    tableName: 'org_assertions',
    fields: [{ label: 'Auto-hold guard', value: 'Enabled (blocks delinquent EINs)' }],
  }),
  'consolidated-receipts': buildSampleMetric({
    headlineValue: '38 receipts',
    headlineUnit: 'FY2026 archive',
    subline: 'Indexed by recipient EIN and fiscal quarter for corporate controller close',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Archived corporate tax letters',
      points: [8, 17, 26, 38],
    },
    citationToken: 'csr_receipts:irs-1771-archive',
    tableName: 'corporate_csr_policies',
    fields: [{ label: 'Substantiation rate', value: '100% IRS Pub 1771 compliant' }],
  }),
  'my-gifts': buildSampleMetric({
    headlineValue: '$2,450',
    headlineUnit: '6 gifts YTD',
    subline: 'Supporting Community Pantry Fund & Youth Reading Lab at Mind Light Test Nonprofit',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Personal charitable giving by quarter ($)',
      groups: [
        { label: 'Q1', primary: 500, secondary: 500 },
        { label: 'Q2', primary: 450, secondary: 450 },
        { label: 'Q3', primary: 500, secondary: 500 },
        { label: 'Q4', primary: 1000, secondary: 1000 },
      ],
    },
    citationToken: 'donor_ledger:alex-rivera-2026',
    tableName: 'donations',
    fields: [{ label: 'Verified outcome', value: '48 household grocery baskets funded' }],
  }),
  'employer-match-trigger': buildSampleMetric({
    headlineValue: '$1,000',
    headlineUnit: '1:1 eligible',
    subline: 'Nov 28 Giving Tuesday gift ready to submit to Bay Area Civic Partners CSR',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Matched YTD', current: 1450, max: 5000, formatted: '$1,450 matched' },
        { label: 'Ready to submit', current: 1000, max: 5000, formatted: '$1,000 eligible' },
      ],
    },
    citationToken: 'match_claim:gift-nov28-1000',
    tableName: 'corporate_csr_policies',
    fields: [{ label: 'Annual employee cap', value: '$2,550 remaining of $5,000 cap' }],
  }),
  'reserve-volunteer-shift': buildSampleMetric({
    headlineValue: 'Sat 9 AM',
    headlineUnit: 'Confirmed',
    subline: 'Saturday Morning Pantry Sorting (Bay 2, Oakland) synced to Apple Wallet',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Dec 13 Pantry Sorting', current: 1, max: 1, formatted: 'Confirmed + Waiver' },
        { label: 'Jan 10 Reading Mentor', current: 1, max: 1, formatted: 'Spot held' },
      ],
    },
    citationToken: 'volunteer_rsvp:shift-dec13-bay2',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Check-in pass', value: 'Active QR in Apple Wallet' }],
  }),
  'my-hours': buildSampleMetric({
    headlineValue: '26.5 hrs',
    headlineUnit: 'QR verified',
    subline: '7 completed shifts across FY2026; eligible for 3 days employer VTO credit',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'sparkline',
      ariaLabel: 'Cumulative verified hours',
      points: [4, 10.5, 18, 26.5],
    },
    citationToken: 'volunteer_hours:alex-rivera-fy26',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Verification method', value: 'On-site Apple Wallet QR scan' }],
  }),
  'donor-digital-waivers': buildSampleMetric({
    headlineValue: '2 / 2',
    headlineUnit: 'valid FY26',
    subline: 'Pantry Food-Safety Waiver & Youth Reading Mentor LiveScan clearance active',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Active Site Clearances', current: 2, max: 2, formatted: 'Valid thru Dec 2027' },
      ],
    },
    citationToken: 'donor_waivers:alex-rivera',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Paper clipboards needed', value: 'None (pre-cleared)' }],
  }),
  'donor-team-invites': buildSampleMetric({
    headlineValue: '3 friends',
    headlineUnit: 'joined Dec 13',
    subline: 'Shared Saturday Pantry shift link via iMessage; 3 of 4 group spots claimed',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Shared Group Spots', current: 3, max: 4, formatted: '3/4 claimed' }],
    },
    citationToken: 'donor_invites:sat-dec13',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Invite link', value: 'mindlight.studio/shifts/sat-pantry' }],
  }),
  'download-tax-receipts': buildSampleMetric({
    headlineValue: '6 / 6',
    headlineUnit: '501(c)(3) PDFs',
    subline: 'Consolidated FY2026 IRS Pub 1771 tax packet ($2,450 deductible) ready',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Substantiated tax-deductible contributions',
      slices: [
        { label: 'Pantry Fund', value: 1650, displayValue: '$1,650' },
        { label: 'Reading Lab', value: 800, displayValue: '$800' },
      ],
    },
    citationToken: 'tax_summary:irs-1771-fy2026',
    tableName: 'donations',
    fields: [{ label: 'Goods or services received', value: '$0 (100% tax-deductible)' }],
  }),
  'donor-irs-1771-summary': buildSampleMetric({
    headlineValue: '$2,450',
    headlineUnit: '100% deduct',
    subline: '$2,450 direct cash gifts ($0 quid-pro-quo FMV deduction adjustments)',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'IRS Schedule A Deductible', current: 2450, max: 2450, formatted: '$2,450.00' },
      ],
    },
    citationToken: 'donor_pub1771:schedule-a',
    tableName: 'donations',
    fields: [{ label: 'Recipient EIN', value: '94-3910422 (Verified 501(c)(3))' }],
  }),
  'donor-daf-employer-archive': buildSampleMetric({
    headlineValue: '$1,450',
    headlineUnit: 'non-deduct match',
    subline: 'Employer 1:1 matched funds tracked separately so personal CPA return stays exact',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'bars',
      ariaLabel: 'Personal deductible vs employer match ($)',
      groups: [
        { label: 'You', primary: 2450, secondary: 2450 },
        { label: 'Match', primary: 1450, secondary: 1450 },
      ],
    },
    citationToken: 'donor_match_split:cpa-fy26',
    tableName: 'corporate_csr_policies',
    fields: [{ label: 'Combined charity impact', value: '$3,900.00 delivered' }],
  }),
  'donor-funded-outcomes': buildSampleMetric({
    headlineValue: '48 boxes',
    headlineUnit: '+ 16 sessions',
    subline: 'Verified aggregate outcomes from Community Pantry & Reading Lab funds',
    provenanceBadge: 'Partner stream',
    chart: { kind: 'sparkline', ariaLabel: 'Cumulative baskets funded', points: [10, 21, 32, 48] },
    citationToken: 'donor_outcomes:fund-impact',
    tableName: 'bilateral_workspace_grants',
    fields: [{ label: 'Household privacy', value: 'Zero-PII aggregate count' }],
  }),
  'donor-program-stories': buildSampleMetric({
    headlineValue: '3 briefs',
    headlineUnit: 'Q4 posted',
    subline: 'Oakland Cold-Storage Expansion & Fall Reading Milestone dispatches with citations',
    provenanceBadge: 'Partner stream',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Quarterly Field Dispatches', current: 3, max: 3, formatted: '3 cited updates' },
      ],
    },
    citationToken: 'donor_briefs:q4-stewardship',
    tableName: 'bilateral_workspace_grants',
    fields: [{ label: 'Latest dispatch', value: 'Dec 2, 2026 (Oakland Bay 2)' }],
  }),
  'supporter-wallet-pass': buildSampleMetric({
    headlineValue: 'Active',
    headlineUnit: '.pkpass live',
    subline: 'Next shift: Sat Dec 13, 9:00 AM · 26.5 YTD hrs · Instant QR check-in',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Apple Wallet Sync', current: 1, max: 1, formatted: 'Pass #SUP-9041 active' },
      ],
    },
    citationToken: 'wallet_pass:sup-9041',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Push updates', value: 'Live shift & gate notifications enabled' }],
  }),
  'donor-qr-checkin-status': buildSampleMetric({
    headlineValue: 'Ready',
    headlineUnit: 'Bay 2 Gate',
    subline: 'Signed rotating QR token armed for Sat Dec 13 08:45-09:15 AM arrival window',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Express Arrival Token', current: 1, max: 1, formatted: 'Armed for Dec 13' },
      ],
    },
    citationToken: 'donor_qr_token:dec13',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Auto-logs VTO hours', value: 'Yes on check-out scan' }],
  }),
  'donor-pass-notifications': buildSampleMetric({
    headlineValue: '2h prior',
    headlineUnit: 'Geo-alert ON',
    subline: 'Surfaces Oakland warehouse parking map & gate code on iPhone lock screen',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Lock-Screen Arrival Brief', current: 1, max: 1, formatted: 'Enabled' }],
    },
    citationToken: 'donor_pass_alerts:sup-9041',
    tableName: 'volunteer_hours',
    fields: [{ label: 'PII stored on pass', value: 'None (opaque pass token)' }],
  }),
  'donor-imessage-commands': buildSampleMetric({
    headlineValue: '4 actions',
    headlineUnit: 'iMessage live',
    subline: 'Text "tax receipt", "next shift", "match gift", or "swap Saturday" to Phil',
    provenanceBadge: 'Workspace record',
    chart: { kind: 'sparkline', ariaLabel: 'Supporter text interactions', points: [2, 4, 6, 9] },
    citationToken: 'donor_imessage:commands',
    tableName: 'volunteer_hours',
    fields: [{ label: 'Median reply latency', value: '1.8 seconds' }],
  }),
};
