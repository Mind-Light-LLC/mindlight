/**
 * Sample stencil payloads for all 18 Board-specific cards in BOARD_CATALOG_ENTRY.
 * Zero `any`, zero em dashes, zero personal names or private case notes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import {
  mutedChip,
  okChip,
  sAct,
  sChart,
  sChk,
  sGoal,
  sRost,
  warnChip,
} from './testOrgSampleStencilBuilders';
import { BOARD_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsBoardMore';

const chk = (id: string, title: string, chip: string, detail?: string) => ({
  id,
  title,
  detail,
  state: 'done' as const,
  status: okChip(chip),
});
const ring = (id: string, label: string, display: string, pct: number) => ({
  id,
  label,
  display,
  pct,
});

export const BOARD_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'board-runway-kpi': sChart(
    '7.4 mo',
    '+1.3 mo YoY',
    { variant: 'spark', points: [6.1, 6.5, 6.9, 7.4] },
    'Operating runway months',
    'Connect bank accounts to compute runway.',
    { line: '$268,400 cash vs $36,200/mo burn', status: okChip('2.47x floor') },
  ),
  'board-990-ratio-kpi': sChart(
    '84.2%',
    'Program IX',
    {
      variant: 'strip',
      parts: [
        { id: 'prog', label: 'Program', display: '84.2%', value: 842 },
        { id: 'mgmt', label: 'Mgmt & Gen', display: '9.6%', value: 96 },
        { id: 'fund', label: 'Fundraising', display: '6.2%', value: 62 },
      ],
    },
    'Program vs overhead split',
    'Categorize expenses to view Form 990 ratios.',
    { line: 'Exceeds 80% board target', status: okChip('Top quartile') },
  ),
  'risk-exceptions': sAct(
    1,
    'watch item',
    [
      {
        id: 'risk-1',
        title: 'CalFood pool spend-down window',
        detail: 'Closes Jan 20 · $24K remaining',
        status: warnChip('45 days'),
        iconName: 'ShieldCheck',
      },
    ],
    'Zero covenant exceptions across active awards.',
    'Review exceptions',
  ),
  'board-financials': sChart(
    '$412,800',
    'FY2026 cash',
    {
      variant: 'donut',
      rings: [
        ring('unrestricted', 'Unrestricted', '$268,400', 65),
        ring('restricted', 'Restricted', '$144,400', 35),
      ],
    },
    'Unrestricted vs restricted cash',
    'No financial summary shared yet.',
    { line: 'Summary-tier fiduciary posture', actionLabel: 'Open cash packet' },
  ),
  'board-reserve-floor': sGoal(
    '+$159.8K',
    'above floor',
    '$108.6K 90-day floor',
    100,
    '$268,400 unrestricted liquidity held',
    { status: okChip('2.47x floor'), actionLabel: 'Review reserve' },
  ),
  'board-restricted-covenants': sChart(
    '$144.4K',
    '4 ASC 958 pools',
    {
      variant: 'gantt',
      axis: ['Q1', 'Q2', 'Q4'],
      todayPct: 35,
      lanes: [
        {
          id: 'cov-pachor',
          label: 'Pacific Horizon',
          sublabel: 'Food & Literacy',
          startPct: 8,
          widthPct: 68,
          tone: 's1',
          amountLabel: '$61K left',
        },
        {
          id: 'cov-read26',
          label: 'Alameda Reading',
          sublabel: 'Youth Lab',
          startPct: 16,
          widthPct: 58,
          tone: 's2',
          amountLabel: '$38K left',
        },
        {
          id: 'cov-calfood',
          label: 'CalFood Pool',
          sublabel: 'Expiring Jan 20',
          startPct: 24,
          widthPct: 34,
          tone: 's3',
          amountLabel: '$24K left',
          warn: true,
        },
      ],
    },
    'Restricted fund release schedule',
    'No restricted covenant pools staged.',
    { line: '$64.2K released on Q4 milestones' },
  ),
  'review-form-ratios': sChart(
    '84.2%',
    'program ratio',
    {
      variant: 'donut',
      rings: [
        ring('program', 'Program Services', '84.2%', 84),
        ring('mgmt', 'Mgmt & General', '9.6%', 10),
        ring('fundraising', 'Fundraising', '6.2%', 6),
      ],
    },
    'Form 990 Part IX functional expense split',
    'No Form 990 Part IX draft staged.',
    { line: 'Schedule O narrative grounded in ledger', actionLabel: 'Inspect Form 990' },
  ),
  'board-public-support-test': sChart(
    '78.4%',
    'passes 33.3%',
    {
      variant: 'area',
      points: [70.2, 72.1, 74.8, 76.5, 78.4],
      axis: ['22', '23', '24', '25', '26'],
    },
    '5-year Schedule A public support test',
    'Schedule A public support data pending.',
    { line: 'Clears 33.3% floor by +45.1 pts', status: okChip('Diversified') },
  ),
  'board-ab488-standing': sChk(
    4,
    4,
    [
      chk('ab-1', 'California AG AB 488', 'Current', 'Active good standing'),
      chk('ab-2', 'AG Form RRF-1', 'Current', 'Next due May 15, 2027'),
      chk('ab-3', 'IRS Pub 78 & BMF 501(c)(3)', 'Current', 'Federal exemption clear'),
      chk('ab-4', 'CA SOS SI-100 & FTB 199', 'Current', 'Corporate & tax filings clear'),
    ],
    'Registry standing checks pending.',
  ),
  'sign-finance-packet': sAct(
    1,
    'packet ready',
    [
      {
        id: 'fp-q4',
        title: 'Q4 Finance Committee Packet',
        detail: 'Plaid cash + QBO trial balance',
        status: warnChip('Treasurer sign-off'),
        iconName: 'FileText',
      },
    ],
    'No finance committee packet awaiting sign-off.',
    'Review packet',
  ),
  'board-audit-committee-docket': sChk(
    18,
    18,
    [
      chk('aud-1', 'Auditor engagement letter', 'Signed'),
      chk('aud-2', 'PBC trial balance schedule (18/18)', 'Complete'),
      chk('aud-3', 'Management letter draft', 'Clean', 'Unmodified clean opinion'),
    ],
    'No active CPA audit docket items.',
  ),
  'board-exec-comp-review': sChk(
    3,
    3,
    [
      chk('comp-1', 'CA sub-$2M comparability data', 'Archived'),
      chk('comp-2', 'Independent committee approval', 'Recorded'),
      chk('comp-3', 'Executive recusal minutes (4.2)', 'Signed'),
    ],
    'Annual executive review items pending.',
  ),
  'board-approvals': sAct(
    2,
    'resolutions',
    [
      {
        id: 'res-2026-08',
        title: 'Res 2026-08: FY2027 Operating Budget',
        detail: '$890K budget · 5/7 votes recorded',
        status: warnChip('2 votes left'),
        iconName: 'ShieldCheck',
      },
      {
        id: 'res-2026-09',
        title: 'Res 2026-09: Dual-Control Bank Signatories',
        detail: '>$10K wire threshold update',
        status: okChip('Staged'),
        iconName: 'KeyRound',
      },
    ],
    'No board resolutions awaiting vote.',
    'Open docket',
  ),
  'board-quorum-tracker': sRost(
    7,
    'directors',
    [
      {
        id: 'dir-chair',
        title: 'Board Chair',
        detail: 'Aye recorded',
        kind: 'person',
        status: okChip('Voted'),
      },
      {
        id: 'dir-treas',
        title: 'Board Treasurer',
        detail: 'Aye recorded',
        kind: 'person',
        status: okChip('Voted'),
      },
      {
        id: 'dir-sec',
        title: 'Board Secretary',
        detail: 'Aye recorded',
        kind: 'person',
        status: okChip('Voted'),
      },
      {
        id: 'dir-gov',
        title: 'Governance Lead',
        detail: 'Reminder queued',
        kind: 'person',
        status: mutedChip('Pending'),
      },
    ],
    [
      { label: 'Voted', tone: 'ok', count: 5 },
      { label: 'Pending', tone: 'quiet', count: 2 },
    ],
    'No active roll-call quorum.',
  ),
  ...BOARD_MORE_SAMPLE_STENCILS,
};
