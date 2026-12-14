/**
 * Sample stencil payloads for all 22 Foundation-specific cards in FOUNDATION_CATALOG_ENTRY.
 * Zero `any`, zero em dashes, zero personal names or private case notes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import {
  okChip,
  sAct,
  sCal,
  sChart,
  sChk,
  sFeed,
  sGoal,
  sPipe,
  sRost,
  warnChip,
} from './testOrgSampleStencilBuilders';
import { FOUNDATION_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsFoundationMore';

const col = (label: string, a: number, b: number) => ({ label, values: [a, b] });
const org = (id: string, title: string, detail: string, chip: string) => ({
  id,
  title,
  detail,
  kind: 'organization' as const,
  status: okChip(chip),
});
const chk = (id: string, title: string, chip: string, detail?: string) => ({
  id,
  title,
  detail,
  state: 'done' as const,
  status: okChip(chip),
});
const fd = (id: string, title: string, detail: string, at: string, when: string) => ({
  id,
  title,
  detail,
  at,
  when,
});

export const FOUNDATION_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'portfolio-overview': sChart(
    '$1.45M',
    '6 grantees',
    {
      variant: 'bars',
      columns: [
        col('MindLt', 96, 100),
        col('Narika', 94, 100),
        col('OakFd', 91, 100),
        col('BayYth', 88, 100),
      ],
      series: ['Completed', 'Target'],
    },
    'Portfolio milestone completion by grantee (%)',
    'No active grantee rooms connected yet.',
    { line: '92% Q4 milestones complete across 6 grantees' },
  ),
  'fnd-payout-pace': sGoal(
    '5.4%',
    '$1.45M / $1.35M',
    '5.0% IRS floor ($1.35M)',
    100,
    'Exceeds minimum qualifying distribution pace',
    { status: okChip('107% covered') },
  ),
  'rfp-list': sPipe(
    [
      { id: 'open', label: 'Open calls', count: 2, amount: '$1.25M' },
      { id: 'review', label: 'Screening', count: 11, amount: '$680K' },
      { id: 'awarded', label: 'Awarded', count: 6, amount: '$1.45M' },
    ],
    '2 open RFPs across Food Security & Family Stability',
    'No open calls published.',
    'Manage calls',
  ),
  'fnd-applicant-fit-queue': sAct(
    11,
    'LOIs in review',
    [
      {
        id: 'loi-mlf',
        title: 'Mind Light Test Nonprofit',
        detail: 'Food & Literacy · AB 488 clear',
        status: okChip('96% fit'),
        iconName: 'ShieldCheck',
      },
      {
        id: 'loi-eb',
        title: 'East Bay Family Hub',
        detail: 'Stability docket · AB 488 clear',
        status: okChip('92% fit'),
        iconName: 'ShieldCheck',
      },
    ],
    'No LOIs awaiting rubric screening.',
    'Screen queue',
  ),
  'fnd-award-pool-allocation': sChart(
    '$520K',
    'unallocated',
    {
      variant: 'meters',
      rows: [
        {
          id: 'food-youth',
          label: 'Food & Youth ($750K)',
          display: '$310K open',
          value: 440,
          max: 750,
        },
        {
          id: 'stability',
          label: 'Family Stability ($500K)',
          display: '$210K open',
          value: 290,
          max: 500,
        },
      ],
    },
    'Unallocated docket pool by area',
    'No RFP docket pool allocated yet.',
    { line: 'Docket decision date Feb 18, 2027' },
  ),
  'grantee-room': sRost(
    6,
    'grantee rooms',
    [
      org('gr-mlf', 'Mind Light Test Nonprofit', '$412.8K net assets · 2 assertions', 'Connected'),
      org('gr-oak', 'Oak Street Community Services', '$640K net assets · FY26 clear', 'Connected'),
    ],
    [{ label: 'Connected', tone: 'ok', count: 6 }],
    'No grantee rooms connected yet.',
    'Open grantee rooms',
  ),
  'fnd-milestone-heatmap': sPipe(
    [
      { id: 'verified', label: 'Verified', count: 22, amount: '92%' },
      { id: 'extended', label: 'Q1 extension', count: 2, amount: '8%' },
    ],
    '22 of 24 bilateral grant deliverables verified',
    'No grant milestones recorded.',
  ),
  'verify-drawdowns': sChart(
    '$64,200',
    '100% tied',
    {
      variant: 'meters',
      rows: [
        {
          id: 'clause-31',
          label: 'Clause 3.1 Pantry Ops',
          display: '$42,400 / $80K',
          value: 42400,
          max: 80000,
        },
        {
          id: 'clause-34',
          label: 'Clause 3.4 Reading Lab',
          display: '$21,800 / $45K',
          value: 21800,
          max: 45000,
        },
      ],
    },
    'Verified drawdown utilization',
    'No verified grantee drawdowns recorded yet.',
    { line: 'Zero disallowed items flagged' },
  ),
  'approve-tranche': sAct(
    1,
    'tranche ready',
    [
      {
        id: 'tranche-3',
        title: 'Tranche 3 release ($31,250)',
        detail: 'Q4 milestones & AB 488 verified',
        status: warnChip('Officer sign-off'),
        iconName: 'DollarSign',
      },
    ],
    'No tranche disbursements pending sign-off.',
    'Review packet',
  ),
  'fnd-clause-variance-guard': sChart(
    '3.2% max',
    '< 10% limit',
    {
      variant: 'bars',
      columns: [col('Pantry', 3, 10), col('Staff', 2, 10), col('Supply', 3, 10)],
      series: ['Variance %', '10% Limit'],
    },
    'Budget line variance vs 10% limit',
    'Zero variance exceptions across active grants.',
    { line: '0 formal budget amendments required' },
  ),
  'fnd-wire-disbursement-log': sCal(
    [
      { id: 'wire-q4-1', title: 'Tranche 3 staged ($31,250)', date: '2026-12-10', when: 'Dec 10' },
      {
        id: 'wire-q4-2',
        title: 'Harbor Civic wire settled ($45,000)',
        date: '2026-12-12',
        when: 'Dec 12',
      },
    ],
    'No wire or ACH grant disbursements scheduled.',
    'Open schedule',
  ),
  'grantee-standing': sRost(
    6,
    'good standing',
    [
      org('st-mlf', 'Mind Light Test Nonprofit', 'Pub 78 + CA AB 488 active', 'Clear'),
      org('st-nar', 'Bay Area Literacy Partners', 'Pub 78 + CA AB 488 active', 'Clear'),
    ],
    [{ label: 'Good standing', tone: 'ok', count: 6 }],
    'No grantee standing checks recorded.',
  ),
  'fnd-990-currency-check': sChk(
    6,
    6,
    [
      chk('f990-1', 'Form 990 e-file receipts (6/6)', 'Current', 'FY24-25 current'),
      chk('f990-2', 'Board-accepted financials', 'Verified', '0 delinquent returns'),
    ],
    'Form 990 filing currency pending.',
  ),
  'fnd-expenditure-responsibility': sFeed(
    [
      fd(
        'er-1',
        'IRS Pub 78 certificate sealed (6 grants)',
        '7-year immutable archive',
        '2026-12-06T12:00:00Z',
        'Dec 6',
      ),
      fd(
        'er-2',
        'Pre-disbursement BMF verification sealed',
        '24 cumulative certs',
        '2026-11-28T15:30:00Z',
        'Nov 28',
      ),
    ],
    'FY2026',
    'Pre-disbursement Pub 78 certificates pending.',
  ),
  'site-visit-notes': sFeed(
    [
      fd(
        'sv-1',
        'Oakland pantry cold-chain walkthrough',
        '3/3 follow-ups closed',
        '2026-11-18T18:00:00Z',
        'Nov 18',
      ),
      fd(
        'sv-2',
        'Youth Reading Lab site observation',
        'Synced to grantee room',
        '2026-11-04T17:00:00Z',
        'Nov 4',
      ),
    ],
    'Q4',
    'No completed site visits logged yet.',
  ),
  ...FOUNDATION_MORE_SAMPLE_STENCILS,
};
