import { CalendarDays, Clock, Heart, ListChecks, Sparkles, Users, Wallet } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule, FeedModel } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const TEAM_ACTIVITY_FEED: FeedModel = {
  span: 'today',
  zeroLine: 'No team activity logged yet today.',
  brief: 'Five team actions logged across Finances, Grants, Donors, Programs, and Events.',
  split: [
    { key: 'finances', label: 'Finances', count: 1, color: '#15803d' },
    { key: 'grants', label: 'Grants', count: 1, color: '#7c3aed' },
    { key: 'donors', label: 'Donors', count: 1, color: '#db2777' },
    { key: 'programs', label: 'Programs', count: 1, color: '#0d9488' },
    { key: 'events', label: 'Events', count: 1, color: '#f4703a' },
  ],
  action: { label: 'See full activity' },
  entries: [
    {
      id: 'act-christina',
      title: 'Christina · Q4 Board Finance Report',
      detail: 'Mechanics Bank · Exported',
      at: '2026-12-14T09:14:00Z',
      when: '9:14 AM',
      actor: {
        name: 'Christina Alvarez',
        avatarUrl: '/images/demo-avatars/christina.jpg?v=2',
        role: 'Executive Director',
      },
      disciplineColor: '#15803d',
      disciplineLabel: 'Finances',
    },
    {
      id: 'act-marcus',
      title: 'Marcus · CalRecycle Grant ($125K)',
      detail: 'Final narrative & budget · Pending',
      at: '2026-12-14T09:02:00Z',
      when: '9:02 AM',
      actor: {
        name: 'Marcus Chen',
        avatarUrl: '/images/demo-avatars/marcus.jpg?v=2',
        role: 'Grants Lead',
      },
      disciplineColor: '#7c3aed',
      disciplineLabel: 'Grants',
    },
    {
      id: 'act-elena',
      title: 'Elena · 14 Year-End thank-yous',
      detail: '$8,450 acknowledged · Completed',
      at: '2026-12-14T08:40:00Z',
      when: '8:40 AM',
      actor: {
        name: 'Elena Ortiz',
        avatarUrl: '/images/demo-avatars/elena.jpg?v=2',
        role: 'Development',
      },
      disciplineColor: '#db2777',
      disciplineLabel: 'Donors',
    },
    {
      id: 'act-devon',
      title: 'Devon · 312 Pantry & Lab visits',
      detail: 'Intake verified · Completed',
      at: '2026-12-13T17:15:00Z',
      when: 'Yesterday',
      actor: {
        name: 'Devon Brooks',
        avatarUrl: '/images/demo-avatars/devon.jpg?v=2',
        role: 'Programs',
      },
      disciplineColor: '#0d9488',
      disciplineLabel: 'Programs',
    },
    {
      id: 'act-hannah',
      title: 'Hannah · 85 Supper Wallet passes',
      detail: 'Oakland Hall · Completed',
      at: '2026-12-13T15:30:00Z',
      when: 'Yesterday',
      actor: {
        name: 'Hannah Morales',
        avatarUrl: '/images/demo-avatars/priya.jpg?v=2',
        role: 'Events',
      },
      disciplineColor: '#f4703a',
      disciplineLabel: 'Events',
    },
  ],
};

const HOME_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'waiting',
    title: 'Recent activity',
    page: 'home',
    group: 'programs',
    icon: ListChecks,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2), s(4, 2)],
    approvable: true,
    sub: 'Recent actions across Finances, Grants, Donors, Programs, and Events.',
    sentence: 'Five team actions logged across your workspaces today.',
    source: 'phil_work_items · Audit log verified',
    stencil: {
      kind: 'feed',
      useModel: () => TEAM_ACTIVITY_FEED,
    },
    detailCols: ['Person', 'Task', 'Status', 'Time'],
    detailRows: [
      ['Christina Alvarez', 'Exported Q4 Board Finance Report', 'Exported', '9:14 AM'],
      ['Marcus Chen', 'CalRecycle Food Recovery Grant ($125K)', 'Pending Approval', '9:02 AM'],
      ['Elena Ortiz', 'Sent 14 Year-End Appeal thank-yous', 'Completed', 'Yesterday'],
      ['Devon Brooks', 'Logged 312 Reading Lab & Pantry visits', 'Completed', 'Yesterday'],
      ['Hannah Morales', 'Issued 85 Autumn Supper Wallet passes', 'Completed', 'Oct 14'],
    ],
  }),
  makeCommunityCard({
    key: 'runway',
    placementKey: 'finances.runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    icon: Wallet,
    defaultSize: s(1, 1),
    fixed: true,
    sub: '6.4 months unrestricted operating reserve.',
    sentence: 'Unrestricted operating cash across two center accounts.',
    source: 'Plaid live feed + QuickBooks Online',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$218.4K', unit: '6.4 mo' },
        line: '6.4 months unrestricted operating reserve.',
        plot: {
          variant: 'area' as const,
          points: [182, 191, 188, 204, 211, 218.4],
          axis: ['Jul', 'Sep', 'Now'],
        },
        plotLabel: 'Operating cash on hand rising from $182K to $218.4K.',
        zeroLine: 'No cash balances synced yet.',
      }),
    },
    detailCols: ['Account', 'Balance', 'Restriction', 'Last Sync'],
    detailRows: [
      ['Mechanics Bank Operating', '$142,800', 'Unrestricted', 'Today 9:12 AM'],
      ['Center Reserve Savings', '$75,600', 'Board Reserve', 'Today 9:12 AM'],
    ],
  }),
  makeCommunityCard({
    key: 'deadlines',
    placementKey: 'grants.deadlines',
    title: 'Deadlines',
    page: 'grants',
    group: 'grants',
    icon: CalendarDays,
    defaultSize: s(1, 1),
    fixed: true,
    sub: 'CalRecycle Food Recovery Grant.',
    sentence: 'CalRecycle Food Recovery closes Dec 17.',
    source: 'Grants pipeline + Submittable',
    stencil: {
      kind: 'calendar',
      useModel: () => ({
        week: [
          { date: '2026-12-14', weekday: 'M', day: 14, count: 0, today: true },
          { date: '2026-12-15', weekday: 'T', day: 15, count: 0 },
          { date: '2026-12-16', weekday: 'W', day: 16, count: 1 },
          { date: '2026-12-17', weekday: 'T', day: 17, count: 1 },
          { date: '2026-12-18', weekday: 'F', day: 18, count: 0 },
          { date: '2026-12-19', weekday: 'S', day: 19, count: 1 },
          { date: '2026-12-20', weekday: 'S', day: 20, count: 0 },
        ],
        entries: [
          {
            id: 'calrecycle',
            title: 'CalRecycle',
            detail: '$125K grant',
            date: '2026-12-17',
            when: 'Dec 17',
          },
          {
            id: 'alameda-q4',
            title: 'Alameda Q4',
            detail: 'Meal log',
            date: '2026-12-19',
            when: 'Dec 19',
          },
        ],
        zeroLine: 'No upcoming deadlines.',
      }),
    },
    detailCols: ['Filing', 'Funder', 'Status', 'Due'],
    detailRows: [
      ['CalRecycle Food Recovery ($125K)', 'CalRecycle', 'Pending Approval', 'Dec 17'],
      ['Alameda County Measure A Report', 'Alameda County', 'On track', 'Jan 12'],
    ],
  }),
  makeCommunityCard({
    key: 'today',
    placementKey: 'donors.today',
    title: 'Today',
    page: 'donors',
    group: 'donor-detail',
    icon: Heart,
    defaultSize: s(1, 1),
    fixed: true,
    sub: '$6,850 received across 4 supporters today.',
    sentence: 'Four new donations arrived today across Givebutter and Every.org.',
    source: 'Givebutter + Every.org sync',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$6,850', unit: '4 gifts' },
        line: 'Received across 4 supporters today.',
        plot: {
          variant: 'area' as const,
          points: [1200, 1850, 2400, 3900, 5200, 6850],
          axis: ['8a', '12p', 'Now'],
        },
        plotLabel: 'Donations received today rising to $6,850 across 4 supporters.',
        zeroLine: 'No donations received today.',
      }),
    },
    detailCols: ['Donor', 'Gift', 'Channel'],
    detailRows: [
      ['Elena Vance', '$5,000', 'Every.org DAF'],
      ['Harbor Hardware Co.', '$1,500', 'Stripe'],
      ['Maya Lin', '$200', 'Every.org Apple Pay'],
      ['Samira Haddad', '$150', 'Givebutter'],
    ],
  }),
  makeCommunityCard({
    key: 'enrolled',
    placementKey: 'programs.enrolled',
    title: 'People enrolled',
    page: 'programs',
    group: 'programs',
    icon: Users,
    defaultSize: s(1, 1),
    fixed: true,
    sub: 'Across 4 center programs.',
    sentence: 'Deduplicated neighbors across Pantry, Tutoring, Family Nav, and Seniors.',
    source: 'Deduplicated center neighbor record',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '312', unit: 'neighbors' },
        line: 'Across 4 center programs.',
        plot: {
          variant: 'donut' as const,
          rings: [
            { id: 'pantry', label: 'Food Pantry', display: '142', pct: 95 },
            { id: 'tutoring', label: 'Tutoring', display: '64', pct: 91 },
            { id: 'family-nav', label: 'Family Nav', display: '38', pct: 84 },
          ],
        },
        plotLabel: '312 neighbors enrolled across Food Pantry, Tutoring, and Family Navigation.',
        zeroLine: 'No active enrollments yet.',
      }),
    },
    detailCols: ['Program', 'Enrolled', 'Capacity'],
    detailRows: [
      ['Community Food Pantry', '142 households', '150'],
      ['After-School Tutoring', '64 youth', '70'],
      ['Family Navigation', '38 families', '45'],
      ['Senior Hot Lunch', '26 seniors', '30'],
    ],
  }),
  makeCommunityCard({
    key: 'week',
    title: 'This week',
    page: 'home',
    group: 'programs',
    icon: Clock,
    defaultSize: s(2, 1),
    presets: [s(2, 1), s(4, 1)],
    sub: 'Distribution days, tutoring sessions, and Saturday supper.',
    sentence: 'Five scheduled sessions across the center this week.',
    source: 'Center calendar + Eventbrite',
    stencil: {
      kind: 'calendar',
      useModel: () => ({
        week: [
          { date: '2026-12-14', weekday: 'Mon', day: 14, count: 1, today: true },
          { date: '2026-12-15', weekday: 'Tue', day: 15, count: 1 },
          { date: '2026-12-16', weekday: 'Wed', day: 16, count: 1 },
          { date: '2026-12-17', weekday: 'Thu', day: 17, count: 2 },
          { date: '2026-12-18', weekday: 'Fri', day: 18, count: 0 },
          { date: '2026-12-19', weekday: 'Sat', day: 19, count: 2 },
          { date: '2026-12-20', weekday: 'Sun', day: 20, count: 0 },
        ],
        entries: [
          {
            id: 'pantry-intake',
            title: 'Sat Pantry Intake',
            detail: '142 households · Maya Lin',
            date: '2026-12-19',
            when: 'Sat 19',
          },
          {
            id: 'sat-supper',
            title: 'Sat Community Supper',
            detail: '148 guests · Main Gymnasium',
            date: '2026-12-19',
            when: 'Sat 19',
          },
        ],
        zeroLine: 'No sessions scheduled this week.',
      }),
    },
    detailCols: ['Session', 'Room', 'Registered', 'Lead'],
    detailRows: [
      ['Sat Pantry Intake', 'Loading Bay + Hall', '142 households', 'Maya Lin'],
      ['Sat Community Supper', 'Main Gymnasium', '148 guests', 'Christina Alvarez'],
    ],
  }),
  makeCommunityCard({
    key: 'phil',
    title: 'What Phil ran',
    page: 'home',
    group: 'programs',
    icon: Sparkles,
    defaultSize: s(2, 1),
    presets: [s(2, 1), s(2, 2)],
    sub: 'Nightly reconciliations and staged drafts logged with citations.',
    sentence: 'Three automated checks and drafts logged since 6 AM.',
    source: 'audit_logs · Append-only run trail',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '3', unit: 'tasks logged' },
        line: 'Nightly reconciliations and staged drafts logged with citations.',
        plot: {
          variant: 'bars' as const,
          columns: [
            { label: 'Mon', values: [4, 2] },
            { label: 'Tue', values: [6, 3] },
            { label: 'Wed', values: [5, 2] },
            { label: 'Thu', values: [8, 4] },
            { label: 'Fri', values: [7, 3] },
          ],
          slots: 5,
          series: ['Checks', 'Drafts'],
        },
        plotLabel: 'Automated Phil checks and drafts logged Monday through Friday.',
        zeroLine: 'No automated runs logged yet.',
      }),
    },
    detailCols: ['Task', 'Started', 'Outcome', 'Citations'],
    detailRows: [
      ['Givebutter Reconciliation', '6:00 AM', '14 deposits tied', 'QuickBooks + Givebutter'],
      ['Pantry Stock Threshold', '7:30 AM', '2 staples <3 days', 'Weekly sign-in sheet.xlsx'],
    ],
  }),
];

const HOME_META = COMMUNITY_ROOM_TABS[0];

export const HOME_ROOM_SPEC: CommunityRoomSpec = {
  ...HOME_META,
  title: 'Home',
  subtitle: 'What needs you today, from every page of the workspace.',
  freshnessLabel: 'Updated just now',
  brief: (
    <>
      <span
        style={{
          display: 'block',
          fontFamily: "'Fraunces', Georgia, serif",
          fontSize: '1.55rem',
          fontWeight: 500,
          letterSpacing: '-0.02em',
          color: '#161411',
          marginBottom: 4,
        }}
      >
        Morning, Christina.
      </span>
      You have <b>2 Phil drafts</b> waiting for sign-off, <b>$218,400</b> in operating cash, and{' '}
      <b>312 neighbors</b> enrolled across Oak Street Community Center.
    </>
  ),
  modules: HOME_MODULES,
  registry: cardRegistry('home', HOME_MODULES),
  defaults: [
    'waiting',
    { key: 'finances.runway', size: s(1, 1) },
    { key: 'grants.deadlines', size: s(1, 1) },
    { key: 'donors.today', size: s(1, 1) },
    { key: 'programs.enrolled', size: s(1, 1) },
    'week',
    'phil',
  ],
};
