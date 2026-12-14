import { Building2, CalendarDays, FileText, Link2, Mail, ShieldCheck, Users } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const EVENTS_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'supper-rsvps',
    title: 'Fall Community Supper',
    page: 'events',
    group: 'programs',
    icon: CalendarDays,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'This Saturday',
    pillOk: true,
    sub: 'Free neighborhood family dinner in Main Gymnasium with 12 sponsor tables.',
    sentence: '148 of 160 seats confirmed for Saturday night.',
    source: 'Eventbrite + Center Events',
    stencil: {
      kind: 'goal',
      useModel: () => ({
        value: { display: '148' },
        target: 'of 160 seats confirmed',
        pct: 93,
        status: { label: 'This Saturday', tone: 'ok' as const },
        line: 'Main Gymnasium · 12 local sponsor tables.',
        details: [
          { label: 'Guest Seats', value: '148 / 160' },
          { label: 'Sponsor Tables', value: '10 / 12' },
          { label: 'Kitchen Crew', value: '14 / 14' },
        ],
      }),
    },
    detailCols: ['Group', 'Count', 'Status'],
    detailRows: [
      ['Neighborhood Families', '118 guests', 'Confirmed'],
      ['Local Business Sponsors', '30 guests', '10 tables set'],
    ],
  }),
  makeCommunityCard({
    key: 'room-schedule',
    title: 'Center room schedule',
    page: 'events',
    group: 'programs',
    icon: Building2,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'No conflicts',
    pillOk: true,
    sub: 'Main Gymnasium, Commercial Kitchen, Reading Lab 2B, and Art Studio.',
    sentence: 'Four center rooms booked across today without overlap.',
    source: 'Center room calendar',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '4 rooms', unit: 'booked today' },
        status: { label: 'No conflicts', tone: 'ok' as const },
        line: 'Main Gymnasium, Commercial Kitchen, Reading Lab 2B, and Art Studio.',
        plot: {
          variant: 'gantt' as const,
          axis: ['9 AM', '2 PM', '7 PM'] as const,
          todayPct: 52,
          lanes: [
            {
              id: 'gym',
              label: 'Main Gymnasium',
              sublabel: 'Senior Tai Chi -> Youth',
              startPct: 10,
              widthPct: 72,
              amountLabel: 'Open 7p',
              tone: 's1' as const,
            },
            {
              id: 'kitchen',
              label: 'Commercial Kitchen',
              sublabel: 'Hot Lunch + Supper prep',
              startPct: 5,
              widthPct: 82,
              amountLabel: 'Booked',
              tone: 's2' as const,
            },
            {
              id: 'lab',
              label: 'Reading Lab 2B',
              sublabel: 'After-school tutoring',
              startPct: 45,
              widthPct: 45,
              amountLabel: '3:30-6p',
              tone: 's3' as const,
            },
          ],
        },
        plotLabel: 'Room schedule from 9 AM to 7 PM with zero overlaps.',
        zeroLine: 'No rooms booked today.',
      }),
    },
    detailCols: ['Room', 'Window', 'Program'],
    detailRows: [
      ['Commercial Kitchen', '8 AM - 6 PM', 'Hot Lunch + Supper Prep'],
      ['Reading Lab 2B', '3:30 - 6 PM', 'After-School Tutoring'],
    ],
  }),
  makeCommunityCard({
    key: 'rsvp-followups',
    title: 'RSVP follow-ups',
    page: 'events',
    group: 'programs',
    icon: Mail,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: 'Drafted',
    approvable: true,
    sub: 'Bilingual SMS reminders for shuttle riders and accessibility seating.',
    sentence: 'Six follow-up confirmations staged for approval.',
    source: 'Eventbrite + Accessibility notes',
    stencil: {
      kind: 'actions',
      useModel: () => ({
        total: 6,
        unit: 'unconfirmed',
        zeroLine: 'All RSVPs confirmed.',
        items: [
          {
            id: 'shuttle',
            title: '4 Senior Shuttle Riders',
            detail: 'Pickup 4:45 PM · Bilingual SMS',
            status: { label: 'Drafted', tone: 'warn' as const },
          },
          {
            id: 'sponsors',
            title: '2 Sponsor Guests',
            detail: 'Dietary check · Email staged',
            status: { label: 'Drafted', tone: 'warn' as const },
          },
        ],
      }),
    },
    detailCols: ['Guest Group', 'Note', 'Channel'],
    detailRows: [
      ['4 Senior Shuttle Riders', 'Pickup 4:45 PM', 'SMS staged'],
      ['2 Sponsor Guests', 'Dietary check', 'Email staged'],
    ],
  }),
  makeCommunityCard({
    key: 'volunteer-shifts',
    title: 'Volunteer shifts',
    page: 'events',
    group: 'programs',
    icon: Users,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: '2 open Sat',
    pillOk: true,
    sub: 'Packing, intake desk, and Saturday community supper setup.',
    sentence: 'Eighteen of twenty volunteer shifts filled this week.',
    source: 'Volunteer schedule',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '18 of 20', unit: 'shifts filled' },
        status: { label: '2 open Sat', tone: 'warn' as const },
        line: 'Packing, intake desk, and Saturday supper setup.',
        plot: {
          variant: 'meters' as const,
          rows: [
            { id: 'wed', label: 'Wed Pantry Unload', display: '6 / 6', value: 6, max: 6 },
            { id: 'fri', label: 'Fri Intake Desk', display: '6 / 6', value: 6, max: 6 },
            { id: 'sat', label: 'Sat Supper Crew', display: '6 / 8', value: 6, max: 8 },
          ],
        },
        plotLabel: 'Volunteer shifts filled across Wednesday, Friday, and Saturday.',
        zeroLine: 'No volunteer shifts scheduled.',
      }),
    },
    detailCols: ['Shift', 'Filled', 'Coordinator'],
    detailRows: [
      ['Wed 7:30 AM Unload', '6 / 6', 'Maya Lin'],
      ['Sat 4:30 PM Supper Host', '6 / 8', 'Christina Alvarez'],
    ],
  }),
];

const COMPLIANCE_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'audit-trail',
    title: 'Immutable audit trail',
    page: 'verification',
    group: 'programs',
    icon: ShieldCheck,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Append-only',
    approvable: true,
    sub: 'Database RLS refuses UPDATE and DELETE on audit_logs so board history stays true.',
    sentence: '1,285 verified events logged with server session attribution.',
    source: 'audit_logs · UPDATE and DELETE refused by RLS',
    stencil: {
      kind: 'feed',
      useModel: () => ({
        span: 'this week',
        zeroLine: 'No audit events recorded yet.',
        brief: '1,285 verified events logged with append-only RLS attribution.',
        entries: [
          {
            id: 'audit-1285',
            title: '#1285 Pantry Intake Sync (142 hh)',
            detail: 'Weekly sign-in sheet.xlsx · Verified',
            at: '2026-12-14T09:10:00Z',
            when: '9:10 AM',
            actor: {
              name: 'Maya Lin',
              avatarUrl: '/images/demo-avatars/elena.jpg?v=2',
              role: 'Pantry Lead',
            },
            disciplineColor: '#0d9488',
            disciplineLabel: 'Programs',
          },
          {
            id: 'audit-1284',
            title: '#1284 Givebutter + QuickBooks Sync',
            detail: '14 gifts reconciled · Raw rows kept',
            at: '2026-12-14T06:00:00Z',
            when: '6:00 AM',
            actor: { name: 'Phil Sync', isAgent: true },
            disciplineColor: '#15803d',
            disciplineLabel: 'Finances',
          },
          {
            id: 'audit-1283',
            title: '#1283 CA Youth Narrative Grounded',
            detail: '4 NOFO prompts cited from records',
            at: '2026-12-13T16:45:00Z',
            when: 'Yesterday',
            actor: {
              name: 'Marcus Chen',
              avatarUrl: '/images/demo-avatars/marcus.jpg?v=2',
              role: 'Grants Lead',
            },
            disciplineColor: '#7c3aed',
            disciplineLabel: 'Grants',
          },
        ],
        action: { label: 'Inspect audit log' },
      }),
    },
    detailCols: ['Audit ID', 'Action', 'Authorized By', 'Proof'],
    detailRows: [
      ['#1285', 'Oak St. Pantry Stock Sync', 'Maya Lin', 'Weekly sign-in sheet.xlsx'],
      ['#1284', '14 Gifts Reconciled', 'Read-Only Sync', 'Raw vendor rows kept'],
    ],
  }),
  makeCommunityCard({
    key: 'filings',
    title: 'Filings and 990',
    page: 'verification',
    group: 'programs',
    icon: FileText,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Current',
    pillOk: true,
    sub: 'IRS Form 990, California AB 488 standing, and Drive board packets indexed.',
    sentence: 'US-FED 501(c)(3) and California AB 488 standing verified.',
    source: 'Jurisdiction compliance registry',
    stencil: {
      kind: 'checklist',
      useModel: () => ({
        done: 3,
        total: 3,
        zeroLine: 'No filings indexed yet.',
        items: [
          {
            id: '990',
            title: 'IRS Form 990 (FY25 Signed)',
            detail: 'Google Drive · 19 grant citations',
            state: 'done' as const,
          },
          {
            id: 'ab488',
            title: 'California RRF-1 / AB 488',
            detail: 'AG Registry · Current standing',
            state: 'done' as const,
          },
          {
            id: 'pub78',
            title: 'IRS Pub 78 501(c)(3) Standing',
            detail: 'EIN 95-4812044 · Active',
            state: 'done' as const,
          },
        ],
        action: { label: 'Open compliance pack' },
      }),
    },
    detailCols: ['Document', 'Origin', 'Cited Across'],
    detailRows: [
      ['FY2025 IRS Form 990', 'Google Drive', 'Grants, Finances, Board'],
      ['California AB 488 Standing', 'AG Registry', 'Givebutter + Public'],
    ],
  }),
  makeCommunityCard({
    key: 'clause-checks',
    title: 'Grant clause checks',
    page: 'verification',
    group: 'grants',
    icon: ShieldCheck,
    defaultSize: s(2, 1),
    presets: [s(2, 1)],
    pill: '0 disallowed',
    pillOk: true,
    sub: 'Continuous covenant checks across all 3 restricted awards.',
    sentence: 'All 3 active awards pass spend-down and admin-cap checks.',
    source: 'QuickBooks Classes 01-03 + Award PDFs',
    stencil: {
      kind: 'checklist',
      useModel: () => ({
        done: 3,
        total: 3,
        zeroLine: 'No grant clauses tracked.',
        items: [
          {
            id: 'c1',
            title: 'Alameda MLF-014 §3 (12% cap)',
            detail: '11.2% · Pass',
            state: 'done' as const,
          },
          {
            id: 'c2',
            title: 'Measure Y Youth Attendance',
            detail: '64 / 60 enrolled · Pass',
            state: 'done' as const,
          },
        ],
      }),
    },
    detailCols: ['Award', 'Rule', 'Result'],
    detailRows: [
      ['Alameda MLF-014', 'Admin cap <= 12%', '11.2% · Compliant'],
      ['Measure Y Youth', 'Min 60 students', '64 enrolled · Compliant'],
    ],
  }),
  makeCommunityCard({
    key: 'connected-sources',
    title: 'Connected sources',
    page: 'verification',
    group: 'programs',
    icon: Link2,
    defaultSize: s(2, 1),
    presets: [s(2, 1)],
    pill: '6 synced',
    pillOk: true,
    sub: 'Read-only live connectors feeding your single governed record.',
    sentence: 'Plaid, QuickBooks, Givebutter, Stripe, Submittable, and Drive synced.',
    source: 'Connector Health Registry',
    stencil: {
      kind: 'roster',
      useModel: () => ({
        total: 6,
        unit: 'live connectors',
        zeroLine: 'No connectors linked yet.',
        members: [
          {
            id: 'plaid-qb',
            title: 'Plaid + QuickBooks Online',
            detail: 'Read-only live ledger',
            kind: 'organization' as const,
            status: { label: 'Synced', tone: 'ok' as const },
          },
          {
            id: 'gb-stripe',
            title: 'Givebutter + Stripe',
            detail: 'Webhook + nightly tie-out',
            kind: 'organization' as const,
            status: { label: 'Synced', tone: 'ok' as const },
          },
        ],
        byStatus: [{ label: 'synced', count: 6, tone: 'ok' as const }],
      }),
    },
    detailCols: ['Connector', 'Sync Mode', 'Status'],
    detailRows: [
      ['Plaid + QuickBooks Online', 'Read-only live', 'Healthy'],
      ['Givebutter + Stripe', 'Webhook + nightly tie-out', 'Healthy'],
    ],
  }),
];

const EVENTS_META = COMMUNITY_ROOM_TABS[5];
const COMPLIANCE_META = COMMUNITY_ROOM_TABS[6];

export const EVENTS_ROOM_SPEC: CommunityRoomSpec = {
  ...EVENTS_META,
  title: 'Events',
  subtitle: 'Neighborhood suppers, volunteer shifts, and community center room bookings.',
  freshnessLabel: 'Eventbrite & Room Calendar synced',
  brief: (
    <>
      <b>148 of 160 seats</b> confirmed for Saturday Supper, with <b>2 volunteer shifts</b> open.
    </>
  ),
  modules: EVENTS_MODULES,
  registry: cardRegistry('events', EVENTS_MODULES),
  defaults: ['supper-rsvps', 'room-schedule', 'rsvp-followups', 'volunteer-shifts'],
};

export const COMPLIANCE_ROOM_SPEC: CommunityRoomSpec = {
  ...COMPLIANCE_META,
  title: 'Compliance',
  subtitle: 'Jurisdiction rules, filing readiness, and your immutable audit trail.',
  freshnessLabel: 'US-FED & US-CA packs active',
  brief: (
    <>
      All <b>3 restricted awards</b> pass clause checks, and <b>CA AB 488</b> standing is current.
    </>
  ),
  modules: COMPLIANCE_MODULES,
  registry: cardRegistry('verification', COMPLIANCE_MODULES),
  defaults: ['audit-trail', 'filings', 'clause-checks', 'connected-sources'],
};
