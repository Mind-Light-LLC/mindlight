import { Building2, Clock, Layers, ListChecks, Package, Users } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const PROGRAMS_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'enrolled',
    title: 'People enrolled',
    page: 'programs',
    group: 'programs',
    icon: Users,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1), s(2, 2)],
    pill: 'Deduplicated',
    pillOk: true,
    sub: 'Weekly service check-ins across all 4 Oak Street programs.',
    sentence: '312 active neighbors served across four programs.',
    source: 'Service events + Intake forms',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '312', unit: 'active neighbors' },
        status: { label: 'Deduplicated', tone: 'ok' as const },
        line: 'Weekly check-ins across all 4 Oak Street programs.',
        plot: {
          variant: 'bars' as const,
          columns: [
            { label: 'W1', values: [248] },
            { label: 'W2', values: [264] },
            { label: 'W3', values: [275] },
            { label: 'W4', values: [289] },
            { label: 'W5', values: [301] },
            { label: 'Now', values: [312] },
          ],
          slots: 6,
        },
        plotLabel: 'Active enrolled neighbors growing from 248 to 312 over six weeks.',
        zeroLine: 'No active enrollments logged.',
      }),
    },
    detailCols: ['Week', 'Unique Households', 'Total Visits'],
    detailRows: [
      ['This Week', '214', '312'],
      ['Last Week', '205', '301'],
    ],
  }),
  makeCommunityCard({
    key: 'directory',
    title: 'Programs',
    page: 'programs',
    group: 'programs',
    icon: Layers,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: '90% full',
    pillOk: true,
    sub: 'Shared neighbor IDs across Pantry, Tutoring, Family Nav, and Senior Lunch.',
    sentence: 'Four active programs run on one shared neighbor record.',
    source: 'nonprofit_programs + enrollments',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '4', unit: 'active programs' },
        status: { label: '90% full', tone: 'ok' as const },
        line: 'Shared neighbor IDs across every center program.',
        plot: {
          variant: 'meters' as const,
          rows: [
            {
              id: 'pantry',
              label: 'Oak St. Food Pantry',
              display: '142 / 150',
              value: 142,
              max: 150,
            },
            {
              id: 'tutoring',
              label: 'After-School Tutoring',
              display: '64 / 70',
              value: 64,
              max: 70,
            },
            { id: 'nav', label: 'Family Resource Nav', display: '38 / 45', value: 38, max: 45 },
            { id: 'lunch', label: 'Senior Hot Lunch', display: '26 / 30', value: 26, max: 30 },
          ],
        },
        plotLabel: 'Enrollment against capacity across four active Oak Street programs.',
        zeroLine: 'No active programs on record.',
      }),
    },
    detailCols: ['Program', 'Enrolled', 'Open Spots', 'Lead'],
    detailRows: [
      ['Oak St. Food Pantry', '142', '8', 'Maya Lin'],
      ['After-School Tutoring', '64', '6', 'Devon Brooks'],
      ['Family Resource Nav', '38', '7', 'Rosa Mendez'],
      ['Senior Hot Lunch', '26', '4', 'Samir Patel'],
    ],
  }),
  makeCommunityCard({
    key: 'pantry-stock',
    title: 'Food pantry stock',
    page: 'programs',
    group: 'programs',
    icon: Package,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Reorder staged',
    approvable: true,
    sub: '4,620 lbs distributed this week; Jasmine rice and shelf milk under 3 days.',
    sentence: 'Two pantry staples fall under three days of stock.',
    source: 'Weekly sign-in sheet.xlsx + Distribution log',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '2 staples', unit: 'under 3 days' },
        status: { label: 'Reorder staged', tone: 'warn' as const },
        line: '4,620 lbs distributed this week; PO staged for sign-off.',
        plot: {
          variant: 'meters' as const,
          rows: [
            {
              id: 'rice',
              label: 'Jasmine rice (42 bags)',
              display: '2 days left',
              value: 28,
              max: 100,
            },
            {
              id: 'milk',
              label: 'Shelf-stable milk (68)',
              display: '3 days left',
              value: 42,
              max: 100,
            },
            {
              id: 'produce',
              label: 'Fresh produce (24 crates)',
              display: '5 days left',
              value: 78,
              max: 100,
            },
          ],
        },
        plotLabel: 'Remaining days of stock for core Food Pantry staples.',
        zeroLine: 'No pantry inventory logged.',
      }),
    },
    detailCols: ['Staple', 'On Hand', 'Weekly Burn', 'Action'],
    detailRows: [
      ['Jasmine rice (5 lb)', '42 bags', '110 bags/wk', 'PO staged ($380)'],
      ['Shelf-stable milk', '68 cartons', '120 cartons/wk', 'PO staged ($260)'],
    ],
  }),
  makeCommunityCard({
    key: 'intake',
    title: 'Sign-ups to place',
    page: 'programs',
    group: 'programs',
    icon: ListChecks,
    defaultSize: s(2, 1),
    presets: [s(2, 1), s(2, 2)],
    pill: 'Needs placement',
    approvable: true,
    viewOnly: () => 'Caseworkers',
    sub: 'Walk-in and QR sign-ups deduplicated against existing households.',
    sentence: 'Fourteen new intake sign-ups ready for placement.',
    source: 'Center Intake QR + Apricot CSV',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '14', unit: 'new intakes' },
        status: { label: 'Needs placement', tone: 'warn' as const },
        line: 'Deduplicated against existing Oak Street households.',
        plot: {
          variant: 'area' as const,
          points: [3480, 3720, 3910, 4190, 4410, 4620],
          axis: ['Oct', 'Nov', 'Now'],
        },
        plotLabel: 'Weekly pounds distributed and intake volume rising from October to now.',
        zeroLine: 'No new sign-ups waiting for placement.',
      }),
    },
    detailCols: ['Household', 'Requested', 'Deduplication Match'],
    detailRows: [
      ['Rivera Family (3)', 'Food Pantry + Tutoring', 'Matched existing pantry ID'],
      ['Chen Household (2)', 'Senior Hot Lunch', 'New enrollment'],
    ],
  }),
  makeCommunityCard({
    key: 'waitlist',
    title: 'Waitlist',
    page: 'programs',
    group: 'programs',
    icon: Clock,
    defaultSize: s(1, 1),
    fixed: true,
    pill: 'Grades 3-5',
    pillOk: true,
    sub: 'Waiting for Tuesday or Thursday reading tutors.',
    sentence: 'Nine youth waiting for tutor pairing.',
    source: 'Tutoring roster',
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '9', unit: 'youth waiting' },
        status: { label: 'Grades 3-5', tone: 'quiet' as const },
        line: 'Waiting for Tue/Thu reading tutors.',
      }),
    },
    detailCols: ['Student', 'Grade', 'Waiting Since'],
    detailRows: [
      ['M. Alvarez', 'Grade 4', '11 days'],
      ['J. Kim', 'Grade 3', '8 days'],
    ],
  }),
  makeCommunityCard({
    key: 'openings',
    title: 'Openings',
    page: 'programs',
    group: 'programs',
    icon: Building2,
    defaultSize: s(1, 1),
    fixed: true,
    pill: 'Ready',
    pillOk: true,
    sub: 'Open spots across Senior Lunch and Reading Lab.',
    sentence: 'Eighteen program openings ready for referral.',
    source: 'Program capacity ledger',
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '18', unit: 'spots open' },
        status: { label: 'Ready', tone: 'ok' as const },
        line: 'Senior Lunch & Thursday Reading Lab.',
      }),
    },
    detailCols: ['Program', 'Open Slots'],
    detailRows: [
      ['Senior Hot Lunch', '4'],
      ['Thursday Reading Lab', '6'],
    ],
  }),
];

const PROGRAMS_META = COMMUNITY_ROOM_TABS[4];

export const PROGRAMS_ROOM_SPEC: CommunityRoomSpec = {
  ...PROGRAMS_META,
  title: 'Programs',
  subtitle: 'Every center program on one deduplicated record of the neighbor and household.',
  freshnessLabel: 'Intake & Pantry synced',
  brief: (
    <>
      <b>312 neighbors</b> are enrolled across 4 center programs, and <b>Jasmine rice</b> in the
      Food Pantry runs out in 2 days unless the staged PO is confirmed.
    </>
  ),
  modules: PROGRAMS_MODULES,
  registry: cardRegistry('programs', PROGRAMS_MODULES),
  defaults: ['enrolled', 'directory', 'pantry-stock', 'intake', 'waitlist', 'openings'],
};
