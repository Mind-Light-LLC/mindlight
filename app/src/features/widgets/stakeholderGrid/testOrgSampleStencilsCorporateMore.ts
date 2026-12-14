/**
 * Sample stencil payloads for Corporate Impact Proof, Vetting, Receipts, and Channels (14 keys).
 * Zero `any`, zero em dashes, zero personal names or private case notes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { okChip, sAct, sChart, sChk, sFeed, sFig, sRost } from './testOrgSampleStencilBuilders';

export const CORPORATE_MORE_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'impact-proof-export': sChart(
    '$84.5K',
    '412 hrs',
    {
      variant: 'sankey',
      flow: {
        src: [['CSR Pool', 85]],
        mid: [['Vetted Charities', 85]],
        dst: [
          ['Food Security', 46],
          ['Literacy', 39],
        ],
        a: [[0, 0, 85]],
        b: [
          [0, 0, 46],
          [0, 1, 39],
        ],
      },
    },
    'CSR pool to NTEE cause outcomes flow',
    'No quarterly impact report data yet.',
    { line: 'Citation-backed across 14 vetted charities' },
  ),
  'corp-sdg-cause-mix': sChart(
    '3 pillars',
    'NTEE verified',
    {
      variant: 'donut',
      rings: [
        { id: 'food', label: 'Food Security', display: '46%', pct: 46 },
        { id: 'literacy', label: 'Youth Literacy', display: '32%', pct: 32 },
        { id: 'stability', label: 'Family Stability', display: '22%', pct: 22 },
      ],
    },
    'CSR cause pillar mix',
    'No cause breakdown recorded yet.',
  ),
  'corp-verified-outcomes': sFig(
    '3,840',
    'baskets + labs',
    'Zero-PII aggregate counts from partner ledgers',
    { status: okChip('0 bytes PII') },
  ),
  'corp-board-deck-brief': sFig(
    'Q4 Deck',
    '100% cited',
    '1-page executive ESG brief with 14 live citations',
    { status: okChip('Ready') },
  ),
  'verify-charity-standing': sRost(
    14,
    'AB 488 verified',
    [
      {
        id: 'vc-1',
        title: 'Mind Light Test Nonprofit',
        detail: 'IRS Pub 78 + CA AG current',
        kind: 'organization',
        status: okChip('Clear'),
      },
      {
        id: 'vc-2',
        title: 'Oakland Pantry Network',
        detail: 'IRS Pub 78 + CA AG current',
        kind: 'organization',
        status: okChip('Clear'),
      },
    ],
    [{ label: 'AB 488 clear', tone: 'ok', count: 14 }],
    'No partner charities screened yet.',
  ),
  'corp-sanctions-ofac-guard': sChk(
    14,
    14,
    [
      {
        id: 'ofac-1',
        title: 'IRS BMF revocation check (14/14)',
        state: 'done',
        status: okChip('Clear'),
      },
      { id: 'ofac-2', title: 'OFAC SDN watch-list sweep', state: 'done', status: okChip('0 hits') },
    ],
    'No EIN screening sweeps recorded.',
  ),
  'corp-pending-nominations': sAct(
    2,
    'orgs nominated',
    [
      {
        id: 'nom-1',
        title: 'East Bay Food Rescue',
        detail: 'IRS Pub 78 & AB 488 active',
        status: okChip('Pre-screened'),
        iconName: 'ShieldCheck',
      },
      {
        id: 'nom-2',
        title: 'Mission Tutoring Collective',
        detail: 'IRS Pub 78 & AB 488 active',
        status: okChip('Pre-screened'),
        iconName: 'ShieldCheck',
      },
    ],
    'No pending staff charity nominations.',
    'Review nominations',
  ),
  'corp-holdback-exceptions': sFig(
    '$0 held',
    'auto-guard ON',
    'Auto-holds payouts if any recipient registration lapses',
    { status: okChip('0 exceptions') },
  ),
  'consolidated-receipts': sFeed(
    [
      {
        id: 'rc-1',
        title: 'Batch #11 501(c)(3) substantiation letters',
        detail: '9 recipient EINs indexed',
        at: '2026-12-05T18:00:00Z',
        when: 'Dec 5',
      },
      {
        id: 'rc-2',
        title: 'November matching gift acknowledgments',
        detail: '100% Pub 1771 compliant',
        at: '2026-11-30T18:00:00Z',
        when: 'Nov 30',
      },
    ],
    'FY2026',
    'No archived tax receipts yet.',
  ),
  'corp-irs-1771-audit': sChk(
    38,
    38,
    [
      {
        id: 'p1771-1',
        title: 'Recipient EIN & gift date verified',
        state: 'done',
        status: okChip('38/38'),
      },
      {
        id: 'p1771-2',
        title: 'Zero quid-pro-quo disclosure check',
        state: 'done',
        status: okChip('Valid'),
      },
    ],
    'No receipts queued for IRS Pub 1771 audit.',
  ),
  'corp-fee-coverage-ledger': sChart(
    '$1,690',
    'fees covered',
    {
      variant: 'bars',
      columns: [
        { label: 'Q1', values: [360, 360] },
        { label: 'Q2', values: [420, 420] },
        { label: 'Q3', values: [430, 430] },
        { label: 'Q4', values: [480, 480] },
      ],
      series: ['Covered ($)', 'Net Cap ($)'],
    },
    'Covered processing fees by quarter ($)',
    'No fee coverage rows recorded yet.',
  ),
  'corp-controller-close-pack': sChk(
    38,
    38,
    [
      {
        id: 'cc-1',
        title: 'NetSuite & QBO GL 6420 tie-out',
        state: 'done',
        status: okChip('Balanced'),
      },
      {
        id: 'cc-2',
        title: 'Merged 38 substantiation PDFs',
        state: 'done',
        status: okChip('Q4 Ready'),
      },
    ],
    'No controller close packet staged.',
  ),
  'corp-slack-bot-feed': sFeed(
    [
      {
        id: 'sl-1',
        title: 'Slack #giving-vto shift claims',
        detail: '19 claims via /mindlight shifts',
        at: '2026-12-06T15:00:00Z',
        when: 'Dec 6',
      },
      {
        id: 'sl-2',
        title: '1-tap gift receipt uploads',
        detail: '24 receipts via /mindlight match',
        at: '2026-12-04T13:00:00Z',
        when: 'Dec 4',
      },
    ],
    'Q4',
    'Slack workspace integration not connected.',
  ),
  'corp-mcp-agent-policy': sChk(
    4,
    4,
    [
      {
        id: 'mcp-1',
        title: 'Read & stage scopes enabled',
        state: 'done',
        status: okChip('Guarded'),
      },
      {
        id: 'mcp-2',
        title: 'Autonomous ACH treasury spend',
        detail: 'Strictly Human-Only',
        state: 'done',
        status: okChip('Blocked'),
      },
    ],
    'MCP enterprise guardrail policy disabled.',
  ),
};
