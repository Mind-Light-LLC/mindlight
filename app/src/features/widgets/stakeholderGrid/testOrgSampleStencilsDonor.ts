/**
 * Sample stencil payloads for all 15 Donor-specific cards in DONOR_CATALOG_ENTRY.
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
  sFig,
  sSetup,
  warnChip,
} from './testOrgSampleStencilBuilders';

export const DONOR_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'my-gifts': sChart(
    '$2,450',
    '6 gifts YTD',
    {
      variant: 'bars',
      columns: [
        { label: 'Q1', values: [500, 500] },
        { label: 'Q2', values: [450, 450] },
        { label: 'Q3', values: [500, 500] },
        { label: 'Q4', values: [1000, 1000] },
      ],
      series: ['Personal', 'Target'],
    },
    'Personal charitable giving by quarter ($)',
    'No charitable gifts recorded yet.',
    { line: 'Community Pantry Fund & Youth Reading Lab' },
  ),
  'employer-match-trigger': sAct(
    1,
    'match eligible',
    [
      {
        id: 'mt-1',
        title: 'Giving Tuesday gift ($1,000)',
        detail: '1:1 eligible · Bay Area Civic CSR',
        status: warnChip('Submit 1:1'),
        iconName: 'Heart',
      },
    ],
    'No gifts awaiting employer match submission.',
    'Submit match',
  ),
  'reserve-volunteer-shift': sCal(
    [
      {
        id: 'vs-1',
        title: 'Saturday Pantry Sorting (Bay 2)',
        date: '2026-12-13',
        when: 'Sat 9 AM',
      },
      { id: 'vs-2', title: 'Youth Reading Lab Mentors', date: '2026-12-10', when: 'Thu 4 PM' },
    ],
    'No volunteer shifts reserved yet.',
    'Browse shifts',
  ),
  'my-hours': sChart(
    '26.5 hrs',
    'QR verified',
    { variant: 'area', points: [4, 10.5, 18, 26.5], axis: ['Q1', 'Q2', 'Q3', 'Q4'] },
    'Cumulative verified volunteer hours',
    'No verified volunteer hours logged yet.',
    { line: 'Eligible for 3 days employer VTO credit' },
  ),
  'donor-digital-waivers': sChk(
    2,
    2,
    [
      { id: 'dw-1', title: 'Pantry Food-Safety Waiver', state: 'done', status: okChip('Valid') },
      {
        id: 'dw-2',
        title: 'Youth Reading LiveScan Clearance',
        state: 'done',
        status: okChip('Valid'),
      },
    ],
    'No volunteer waivers on file.',
  ),
  'donor-team-invites': sAct(
    3,
    'friends joined',
    [
      {
        id: 'ti-1',
        title: 'Saturday Pantry Group Hold',
        detail: '3 of 4 group spots claimed',
        status: okChip('Dec 13'),
        iconName: 'Users',
      },
    ],
    'No active group shift invites.',
    'Share shift link',
  ),
  'download-tax-receipts': sChart(
    '6 / 6',
    '501(c)(3) PDFs',
    {
      variant: 'donut',
      rings: [
        { id: 'pantry', label: 'Pantry Fund', display: '$1,650', pct: 67 },
        { id: 'reading', label: 'Reading Lab', display: '$800', pct: 33 },
      ],
    },
    'Substantiated tax-deductible contributions',
    'No 501(c)(3) tax receipts archived yet.',
    { line: 'Consolidated FY2026 IRS Pub 1771 packet' },
  ),
  'donor-irs-1771-summary': sChart(
    '$2,450',
    '100% deduct',
    {
      variant: 'strip',
      parts: [
        { id: 'cash', label: '100% Deductible', display: '$2,450', value: 2450 },
        { id: 'fmv', label: 'FMV Adjustment', display: '$0', value: 0 },
      ],
    },
    'IRS Pub 1771 deductibility breakdown',
    'No tax year summary recorded yet.',
  ),
  'donor-daf-employer-archive': sChart(
    '$1,450',
    'non-deduct match',
    {
      variant: 'bars',
      columns: [
        { label: 'You', values: [2450, 2450] },
        { label: 'Match', values: [1450, 1450] },
      ],
      series: ['Personal', 'Employer'],
    },
    'Personal deductible vs employer match ($)',
    'No DAF or employer-matched rows recorded.',
  ),
  'donor-funded-outcomes': sFig(
    '48 boxes',
    '+ 16 sessions',
    'Zero-PII outcomes from Community Pantry & Reading Lab',
    { status: okChip('Verified') },
  ),
  'donor-program-stories': sFeed(
    [
      {
        id: 'st-1',
        title: 'Oakland Cold-Storage Expansion milestone',
        detail: '1,420 households served',
        at: '2026-12-02T16:00:00Z',
        when: 'Dec 2',
      },
      {
        id: 'st-2',
        title: 'Fall Reading Lab cohort graduation',
        detail: '22 mentoring sessions',
        at: '2026-11-19T16:00:00Z',
        when: 'Nov 19',
      },
    ],
    'Q4',
    'No stewardship briefings posted yet.',
  ),
  'supporter-wallet-pass': sSetup(
    'Apple Wallet Pass',
    'Carry live QR check-in, next shift details, and YTD hours.',
    'Add to Wallet',
    'tab:wallet-pass',
    [
      { label: 'Signed supporter pass #SUP-9041 active', done: true },
      { label: 'Saturday 9:00 AM shift synced', done: true },
    ],
  ),
  'donor-qr-checkin-status': sFig(
    'Ready',
    'Bay 2 Gate',
    'Signed rotating QR token armed for Sat Dec 13 arrival',
    { status: okChip('Armed') },
  ),
  'donor-pass-notifications': sFig(
    '2h prior',
    'Geo-alert ON',
    'Parking map and gate code surface before shift arrival',
    { status: okChip('Enabled') },
  ),
  'donor-imessage-commands': sSetup(
    'iMessage with Phil',
    'Text Phil for instant tax PDFs, shift swaps, or match links.',
    'Configure SMS',
    'settings:organization-profile',
    [
      { label: 'Verified mobile command link active', done: true },
      { label: 'Zero PII exposed in SMS replies', done: true },
    ],
  ),
};
