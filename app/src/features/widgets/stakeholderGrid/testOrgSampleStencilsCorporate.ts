/**
 * Sample stencil payloads for all 26 Corporate-specific cards in CORPORATE_CATALOG_ENTRY.
 * Zero `any`, zero em dashes, zero personal names or private case notes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import {
  okChip,
  sAct,
  sCal,
  sChart,
  sChk,
  sGoal,
  sPipe,
  warnChip,
} from './testOrgSampleStencilBuilders';
import { CORPORATE_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsCorporateMore';

export const CORPORATE_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'corp-budget-pulse': sGoal(
    '56.3%',
    '$84.5K / $150K',
    '$150,000 annual pool',
    56,
    '$65,500 remaining across 1:1 matching and VTO',
    { status: okChip('94% pace') },
  ),
  'corp-participation-rate': sChart(
    '38.4%',
    '142 employees',
    { variant: 'spark', points: [26.1, 30.4, 34.8, 38.4] },
    'Employee CSR participation rate (%)',
    'No employee participation recorded yet.',
    { line: 'Up from 26.1% in Q1 across 370 staff' },
  ),
  'corp-quarterly-velocity': sChart(
    '$24.0K',
    '118 hrs Q4',
    {
      variant: 'bars',
      columns: [
        { label: 'Q1', values: [18, 84] },
        { label: 'Q2', values: [21, 102] },
        { label: 'Q3', values: [22, 108] },
        { label: 'Q4', values: [24, 118] },
      ],
      series: ['Match ($K)', 'VTO hrs'],
    },
    'Quarterly matched dollars ($K) and VTO hours',
    'No quarterly velocity recorded yet.',
  ),
  'csr-pool': sChart(
    '$65,500',
    '1.0x match',
    {
      variant: 'donut',
      rings: [
        { id: 'csr-pool-slice-0', label: 'Available', display: '$65,500', pct: 44 },
        { id: 'csr-pool-slice-1', label: 'Deployed', display: '$84,500', pct: 56 },
      ],
    },
    'CSR pool breakdown',
    'No corporate matching policy configured.',
    { line: '$84,500 deployed of $150,000 annual pool' },
  ),
  'corp-employee-caps': sChart(
    '$5,000',
    'per-emp cap',
    {
      variant: 'meters',
      rows: [
        {
          id: 'median-claim',
          label: 'Median claim ($595)',
          display: '12% of cap',
          value: 595,
          max: 5000,
        },
        {
          id: 'power-givers',
          label: 'High utilization cohort (19)',
          display: '88% of cap',
          value: 4400,
          max: 5000,
        },
      ],
    },
    'Per-employee annual match cap utilization',
    'No employee matching caps configured.',
    { line: '100% ACH/card processing fees covered' },
  ),
  'match-ledger': sAct(
    2,
    'matches staged',
    [
      {
        id: 'ml-1',
        title: 'Saturday Pantry Sorting match',
        detail: '14 spots · $3,500 staged',
        status: warnChip('Controller'),
        iconName: 'DollarSign',
      },
      {
        id: 'ml-2',
        title: 'Youth Reading Lab Mentors match',
        detail: '8 spots · $2,000 approved',
        status: okChip('Approved'),
        iconName: 'DollarSign',
      },
    ],
    'No employee gift matches staged.',
    'Review batch',
  ),
  'corp-payout-batches': sPipe(
    [
      { id: 'staged', label: 'Staged', count: 2, amount: '$5,500' },
      { id: 'controller', label: 'Controller', count: 1, amount: '$3,500' },
      { id: 'settled', label: 'Settled', count: 11, amount: '$84,500' },
    ],
    'Batch #11 paid ($18.4K); Batch #12 staged',
    'No payout batches staged.',
  ),
  'corp-department-matching': sChart(
    '4 depts',
    'Eng leads',
    {
      variant: 'bars',
      columns: [
        { label: 'Eng', values: [31, 48] },
        { label: 'Ops', values: [24, 41] },
        { label: 'Prod', values: [18, 32] },
        { label: 'Legal', values: [12, 21] },
      ],
      series: ['Matched ($K)', 'Participants'],
    },
    'Matched giving by department ($K)',
    'No department matching rows recorded.',
  ),
  'corp-vto-allowance': sGoal(
    '412 hrs',
    'of 640 pledge',
    '640 hrs company pledge',
    64,
    '16 hrs/yr paid VTO per eligible employee',
    { status: okChip('64.4% used') },
  ),
  'corp-upcoming-rosters': sCal(
    [
      {
        id: 'cr-1',
        title: 'Oakland Pantry Roster (14/15)',
        date: '2026-12-13',
        when: 'Sat Dec 13',
      },
      { id: 'cr-2', title: 'Youth Reading Mentors (8/10)', date: '2026-12-14', when: 'Sun Dec 14' },
    ],
    'No upcoming group rosters booked.',
    'Open rosters',
  ),
  'corp-waiver-readiness': sChk(
    20,
    22,
    [
      {
        id: 'cw-1',
        title: 'Digital liability waivers signed (20/22)',
        state: 'done',
        status: okChip('91%'),
      },
      {
        id: 'cw-2',
        title: 'Apple Wallet QR passes synced (20/22)',
        state: 'done',
        status: okChip('Active'),
      },
      {
        id: 'cw-3',
        title: '2 pending volunteer reminders',
        state: 'due',
        status: warnChip('Nudged'),
      },
    ],
    'No volunteer waivers required.',
  ),
  'shift-holds': sCal(
    [
      {
        id: 'sh-1',
        title: 'Saturday Pantry Sorting (Oakland Bay 2)',
        date: '2026-12-13',
        when: '14 spots',
      },
      { id: 'sh-2', title: 'Youth Reading Lab Mentors', date: '2026-12-14', when: '8 spots' },
    ],
    'No group volunteer shift holds active.',
    'Manage shifts',
  ),
  ...CORPORATE_MORE_SAMPLE_STENCILS,
};
