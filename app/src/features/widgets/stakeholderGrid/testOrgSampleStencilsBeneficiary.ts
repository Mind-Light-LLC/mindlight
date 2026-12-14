/**
 * Sample stencil payloads for all 17 Beneficiary-specific cards in BENEFICIARY_CATALOG_ENTRY.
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
  sGoal,
  sRost,
  sSetup,
} from './testOrgSampleStencilBuilders';

export const BENEFICIARY_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'pass-balance': sChart(
    '$245',
    'active',
    {
      variant: 'meters',
      rows: [
        {
          id: 'food-pass',
          label: 'Alameda Food & Transit Pass',
          display: '$245 of $350',
          value: 24500,
          max: 35000,
        },
      ],
    },
    'Mind Light Pass remaining balance',
    'No active household benefit pass assigned yet.',
    { line: 'Grocery, transit, and utility guardrails active' },
  ),
  'track-assistance-claim': sAct(
    1,
    'claim approved',
    [
      {
        id: 'claim-util',
        title: 'Winter Utility Relief ($185)',
        detail: 'Approved reusing residency vault doc',
        status: okChip('Approved'),
        iconName: 'ShieldCheck',
      },
    ],
    'No active assistance requests on file.',
    'Request support',
  ),
  'ben-allowed-merchants': sChart(
    '3 MCCs',
    'active now',
    {
      variant: 'strip',
      parts: [
        { id: 'grocery', label: 'Grocery', display: '$160', value: 160 },
        { id: 'transit', label: 'Transit', display: '$50', value: 50 },
        { id: 'utility', label: 'Utility', display: '$35', value: 35 },
      ],
    },
    'Approved merchant MCC guardrails',
    'No merchant category guardrails configured.',
    { line: 'Cash, alcohol, and gambling blocked at rail' },
  ),
  'ben-zero-pii-shield': sChk(
    4,
    4,
    [
      {
        id: 'pii-1',
        title: 'Zero SSN or street address on pass',
        state: 'done',
        status: okChip('Protected'),
      },
      {
        id: 'pii-2',
        title: 'Household-private RLS isolation',
        state: 'done',
        status: okChip('Enforced'),
      },
      {
        id: 'pii-3',
        title: 'Zero funder/donor visibility',
        state: 'done',
        status: okChip('Blocked'),
      },
      { id: 'pii-4', title: 'Opaque pass token active', state: 'done', status: okChip('Verified') },
    ],
    'Privacy verification checks pending.',
  ),
  'pantry-slot-reservation': sCal(
    [
      {
        id: 'pan-1',
        title: 'Express Bay B Grocery Pickup',
        date: '2026-12-10',
        when: 'Thu 4:30 PM',
      },
      { id: 'pan-2', title: 'Fresh Produce Box Window', date: '2026-12-13', when: 'Sat 10 AM' },
    ],
    'No pantry pickup window reserved yet.',
    'Choose a window',
  ),
  'ben-dietary-preferences': sFig(
    'Saved',
    '4 preferences',
    'Halal protein, nut-free snacks, fresh greens, infant box',
    { status: okChip('Pre-packed') },
  ),
  'ben-express-qr-pickup': sSetup(
    'Express Bay B Pass',
    'Scan Apple Wallet QR at pickup with zero public intake line.',
    'Open Express Pass',
    'tab:pantry',
    [
      { label: 'Wallet pass armed for Express Bay B', done: true },
      { label: 'Zero paper intake forms required', done: true },
    ],
  ),
  'ben-nutrition-credits': sGoal(
    '$45.00',
    'Market Match',
    '$60.00 monthly credit',
    75,
    'Accepted at local partner farmers markets',
    { status: okChip('Through Dec 31') },
  ),
  'family-program-enrollment': sRost(
    2,
    'enrolled',
    [
      {
        id: 'prog-1',
        title: 'After-School Reading Lab',
        detail: 'Grade 3 · Tue/Thu sessions',
        kind: 'organization',
        status: okChip('Active'),
      },
      {
        id: 'prog-2',
        title: 'Family Financial Wellness',
        detail: 'Weekend cohort',
        kind: 'organization',
        status: okChip('Enrolled'),
      },
    ],
    [{ label: 'Active enrollments', tone: 'ok', count: 2 }],
    'No family program enrollments yet.',
  ),
  'ben-youth-reading-progress': sChart(
    '22 sessions',
    'Level M -> O',
    { variant: 'spark', points: [3, 7, 11, 14] },
    'Books completed this term',
    'No reading sessions logged yet.',
    { line: '14 books completed · Winter Book Fair voucher ready' },
  ),
  'ben-workshop-calendar': sCal(
    [
      {
        id: 'wk-1',
        title: 'Tenant Rights & Utility Savings Clinic',
        date: '2026-12-14',
        when: 'Sat 10:30 AM',
      },
    ],
    'No upcoming family workshops scheduled.',
    'View workshops',
  ),
  'caseworker-appointments': sCal(
    [
      {
        id: 'ap-1',
        title: 'Coordinator Check-In (Room 3 / Phone)',
        date: '2026-12-11',
        when: 'Fri 2:00 PM',
      },
    ],
    'No coordinator check-ins scheduled.',
    'Schedule check-in',
  ),
  'ben-imessage-reschedule': sSetup(
    'Language & SMS Swaps',
    'Reply in Spanish, Cantonese, Arabic, or English to move any slot.',
    'Set preferences',
    'tab:appointments',
    [
      { label: '4 languages enabled on SMS channel', done: true },
      { label: 'Zero clinical PHI sent over SMS', done: true },
    ],
  ),
  'ben-transit-voucher-ride': sFig(
    '$12.00',
    'Clipper / BART',
    'Round-trip transit credit armed for check-in day',
    { status: okChip('MCC 4111') },
  ),
  'household-document-vault': sFig(
    '3 files',
    'AES-256 RLS',
    'Residency letter, utility approval, and transit eligibility',
    { status: okChip('Private') },
  ),
  'ben-reusable-eligibility-proof': sChk(
    3,
    3,
    [
      {
        id: 'ep-1',
        title: 'Residency verification letter',
        state: 'done',
        status: okChip('Valid 12m'),
      },
      {
        id: 'ep-2',
        title: 'Household size attestation',
        state: 'done',
        status: okChip('Verified'),
      },
      {
        id: 'ep-3',
        title: 'Linked across 3 seasonal aid programs',
        state: 'done',
        status: okChip('Active'),
      },
    ],
    'No reusable eligibility proofs stored.',
  ),
  'ben-sharing-consent-log': sFeed(
    [
      {
        id: 'sc-1',
        title: 'Utility verification shared with Assigned Coordinator',
        detail: 'Explicit household approval',
        at: '2026-12-04T15:00:00Z',
        when: 'Dec 4',
      },
    ],
    'Q4',
    'Zero external vault shares recorded.',
  ),
};
