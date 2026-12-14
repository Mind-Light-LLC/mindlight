import { Heart, Mail, TrendingUp, UserCheck, Users } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const DONORS_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'today',
    title: 'Today',
    page: 'donors',
    group: 'donor-detail',
    icon: Heart,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: '2 within 48h',
    approvable: true,
    sub: 'Recent major gifts and first-time neighborhood donors staged for review.',
    sentence: 'Four supporters are ready for personal stewardship today.',
    source: 'Givebutter + Stripe + QuickBooks',
    stencil: {
      kind: 'actions',
      useModel: () => ({
        total: 4,
        unit: 'worth a note',
        zeroLine: 'No donor stewardship notes pending today.',
        items: [
          {
            id: 'elena-vance',
            title: 'Elena Vance · $5,000',
            detail: 'Pantry Match · Every.org DAF',
            status: { label: '48h SLA', tone: 'warn' as const },
          },
          {
            id: 'harbor-hardware',
            title: 'Harbor Hardware · $1,500',
            detail: 'Supper Sponsor · Stripe',
            status: { label: 'Draft ready', tone: 'ok' as const },
          },
          {
            id: 'webb-family',
            title: 'Marcus & Tia Webb · $450',
            detail: 'Tutoring · Givebutter',
            status: { label: 'Draft ready', tone: 'ok' as const },
          },
        ],
        action: { label: 'Review donor notes' },
      }),
    },
    detailCols: ['Donor', 'Amount', 'Gift Date', 'Draft Status'],
    detailRows: [
      ['Elena Vance', '$5,000', 'Yesterday', 'Draft staged (48h rule)'],
      ['Harbor Hardware Co.', '$1,500', '2 days ago', 'Draft staged'],
      ['Marcus & Tia Webb', '$450', 'Today 8:40 AM', 'Draft staged'],
    ],
  }),
  makeCommunityCard({
    key: 'giving',
    title: 'Giving this year',
    page: 'donors',
    group: 'donor-detail',
    icon: TrendingUp,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: '86% to goal',
    pillOk: true,
    sub: 'Individual, recurring monthly, and neighborhood business sponsorships.',
    sentence: '$94,200 raised toward the $110K annual community goal.',
    source: 'Givebutter + Stripe Ledger',
    stencil: {
      kind: 'goal',
      useModel: () => ({
        value: { display: '$94,200' },
        target: 'of $110K annual goal',
        pct: 86,
        status: { label: '86% to goal', tone: 'ok' as const },
        line: '+14% ahead of last fall across 119 supporters.',
        details: [
          { label: 'Major Gifts (19)', value: '$51,400' },
          { label: 'Monthly Sustainers (88)', value: '$24,800' },
          { label: 'Local Sponsors (12)', value: '$18,000' },
        ],
      }),
    },
    detailCols: ['Tier', 'Donors', 'YTD Total'],
    detailRows: [
      ['Major ($1,000+)', '19', '$51,400'],
      ['Monthly Sustainers', '88', '$24,800'],
      ['Local Sponsors', '12', '$18,000'],
    ],
  }),
  makeCommunityCard({
    key: 'thanks',
    title: 'Thank-you notes',
    page: 'donors',
    group: 'donor-detail',
    icon: Mail,
    defaultSize: s(1, 1),
    fixed: true,
    pill: '48h SLA',
    approvable: true,
    sub: 'Written with the exact fund each donor backed.',
    sentence: 'Three tax-receipted thank-you drafts await sign-off.',
    source: 'Donor Outreach queue',
    stencil: {
      kind: 'actions',
      useModel: () => ({
        total: 3,
        unit: 'drafts ready',
        items: [
          { id: 'ty-elena', title: 'Elena Vance', detail: 'Email + Card · Cold Storage' },
          { id: 'ty-harbor', title: 'Harbor Hardware', detail: 'Email · Community Supper' },
        ],
        zeroLine: 'All thank-you notes sent.',
      }),
    },
    detailCols: ['Recipient', 'Channel', 'Program Mentioned'],
    detailRows: [
      ['Elena Vance', 'Email + Card', 'Pantry Cold Storage'],
      ['Harbor Hardware', 'Email', 'Fall Community Supper'],
    ],
  }),
  makeCommunityCard({
    key: 'retention',
    title: 'Who came back',
    page: 'donors',
    group: 'donor-detail',
    icon: UserCheck,
    defaultSize: s(1, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: '+6 pts YoY',
    pillOk: true,
    sub: 'Neighbors who gave in 2025 and renewed in 2026.',
    sentence: 'Repeat donor retention stands at 68%.',
    source: 'Donor retention report',
    stencil: {
      kind: 'goal',
      useModel: () => ({
        value: { display: '68%' },
        target: 'repeat donor rate',
        pct: 68,
        status: { label: '+6 pts YoY', tone: 'ok' as const },
      }),
    },
    detailCols: ['Cohort', 'Renewed', 'Total'],
    detailRows: [
      ['2025 Sustainers', '74', '88'],
      ['2025 Event Guests', '41', '81'],
    ],
  }),
  makeCommunityCard({
    key: 'lapsed',
    title: 'Gone quiet',
    page: 'donors',
    group: 'donor-detail',
    icon: Users,
    defaultSize: s(2, 1),
    fixed: true,
    pill: 'Call list',
    pillOk: true,
    sub: 'Supporters from last fall with no 2026 gift yet, ranked for personal outreach.',
    sentence: 'Eleven last-year sponsors have not renewed yet.',
    source: 'Givebutter history + Eventbrite',
    stencil: {
      kind: 'roster',
      useModel: () => ({
        total: 11,
        unit: 'last-year donors',
        zeroLine: 'Every prior-year supporter has renewed.',
        members: [
          {
            id: 'oakridge',
            title: 'Oakridge Bakery',
            detail: '$1,200 (Nov 25) · Invite to Sat Supper',
            kind: 'organization' as const,
            status: { label: 'Call list', tone: 'warn' as const },
          },
          {
            id: 'sonia-patel',
            title: 'Dr. Sonia Patel',
            detail: '$1,000 (Oct 25) · ED phone check-in',
            kind: 'person' as const,
            status: { label: 'Call list', tone: 'warn' as const },
          },
        ],
        byStatus: [{ label: 'to reach out', count: 11, tone: 'warn' as const }],
      }),
    },
    detailCols: ['Supporter', 'Last Gift', 'Suggested Touch'],
    detailRows: [
      ['Oakridge Bakery', '$1,200 (Nov 25)', 'Invite to Sat Supper'],
      ['Dr. Sonia Patel', '$1,000 (Oct 25)', 'ED phone check-in'],
    ],
  }),
];

const DONORS_META = COMMUNITY_ROOM_TABS[3];

export const DONORS_ROOM_SPEC: CommunityRoomSpec = {
  ...DONORS_META,
  title: 'Donors',
  subtitle:
    'Neighbors, families, and local sponsors supporting the center, with 48-hour thank-yous.',
  freshnessLabel: 'Givebutter & Stripe synced',
  brief: (
    <>
      <b>4 supporters</b> are worth a personal note today, and annual giving reached <b>$94,200</b>{' '}
      (+14% vs last fall).
    </>
  ),
  modules: DONORS_MODULES,
  registry: cardRegistry('donors', DONORS_MODULES),
  defaults: ['today', 'giving', 'thanks', 'retention', 'lapsed'],
};
