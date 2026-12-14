/**
 * Synthetic Store pack fixtures for tests and dev previews ONLY.
 * Never import this file from production code.
 */
import type { RecordSetKey, WorkspacePack } from './packModel';
import { MADE_BY_MIND_LIGHT_PACKS } from './madeByMindLightPacks';
import { field, list, readsList, readsRecord, size } from './packBuilders';

const AFTER_SCHOOL_TUTORING: WorkspacePack = {
  id: 'after-school-tutoring',
  name: 'After-school Tutoring',
  blurb: 'Students waiting, sessions, reading growth, and tutor hours',
  iconId: 'school',
  colorId: 'team',
  origin: {
    kind: 'nonprofit',
    orgName: 'Northgate Youth Partners',
    city: 'Oakland, CA',
    verified: true,
  },
  review: { reviewedOn: '2026-11-18', usedBy: 22 },
  cards: [
    {
      key: 'students-waiting',
      title: 'Students waiting for a tutor',
      mark: 'table',
      shape: 'Table, longest wait first',
      size: size(2, 1),
      iconId: 'hourglass',
      reads: readsList('students'),
    },
    {
      key: 'sessions-this-term',
      title: 'Sessions this term',
      mark: 'bars',
      shape: 'Bars by week',
      size: size(2, 1),
      iconId: 'calendar-days',
      reads: readsList('sessions'),
    },
    {
      key: 'reading-level-growth',
      title: 'Reading level growth',
      mark: 'area',
      shape: 'Area by month',
      size: size(2, 2),
      iconId: 'trending-up',
      reads: readsList('students'),
    },
    {
      key: 'tutor-hours',
      title: 'Tutor hours',
      mark: 'meters',
      shape: 'Meters by tutor',
      size: size(1, 1),
      iconId: 'clock',
      reads: readsList('tutors'),
    },
  ],
  lists: [
    list('students', 'Students', 'people', [
      field('name', 'Name'),
      field('grade', 'Grade'),
      field('school', 'School'),
      field('reading-level', 'Reading level', 'choice', 'everyone', ['Below', 'At', 'Above']),
      field('start-date', 'Start date', 'date'),
      field('tutor', 'Tutor'),
      field('guardian-phone', 'Guardian phone', 'phone', 'leads'),
    ]),
    list('sessions', 'Sessions', 'programs', [
      field('date', 'Date', 'date'),
      field('student', 'Student'),
      field('tutor', 'Tutor'),
      field('minutes', 'Minutes', 'number'),
      field('session-note', 'Session note', 'long_text'),
    ]),
    list('tutors', 'Tutors', null, [
      field('name', 'Name'),
      field('email', 'Email'),
      field('subjects', 'Subjects'),
      field('availability', 'Weekly availability'),
      field('hours', 'Hours', 'number'),
      field('background-check', 'Background check', 'choice', 'admins', [
        'Clear',
        'Pending',
        'Expired',
      ]),
    ]),
  ],
};

const RAPID_REHOUSING: WorkspacePack = {
  id: 'rapid-rehousing-placements',
  name: 'Rapid Rehousing Placements',
  blurb: 'Households searching, landlords, and placements against a county contract',
  iconId: 'housing',
  colorId: 'emerald',
  origin: {
    kind: 'nonprofit',
    orgName: 'Bayside Housing Collective',
    city: 'Oakland, CA',
    verified: true,
  },
  review: { reviewedOn: '2026-11-18', usedBy: 14 },
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      mark: 'funnel',
      shape: 'Funnel by stage',
      size: size(2, 2),
      iconId: 'users',
      reads: readsRecord('cases'),
    },
    {
      key: 'placements-vs-contract',
      title: 'Placements vs county contract',
      mark: 'meters',
      shape: 'Meters by contract',
      size: size(1, 1),
      iconId: 'trending-up',
      reads: readsRecord('cases'),
    },
    {
      key: 'unit-inspections',
      title: 'Unit inspections',
      mark: 'table',
      shape: 'Table, oldest inspection first',
      size: size(2, 1),
      iconId: 'clipboard-list',
      reads: readsList('landlords'),
    },
    {
      key: 'landlords-to-call',
      title: 'Landlords to call',
      mark: 'table',
      shape: 'Table, quiet longest first',
      size: size(2, 1),
      iconId: 'landmark',
      reads: readsList('landlords'),
    },
    {
      key: 'grants-paying-for-placements',
      title: 'Grants paying for placements',
      mark: 'sankey',
      shape: 'Sankey from award to placement',
      size: size(2, 1),
      iconId: 'wallet',
      reads: readsRecord('grants'),
    },
  ],
  lists: [
    list('landlords', 'Landlords', null, [
      field('landlord', 'Landlord name'),
      field('property', 'Property'),
      field('units', 'Units offered', 'number'),
      field('bedrooms', 'Bedrooms', 'number'),
      field('rent', 'Rent asked', 'number'),
      field('vouchers', 'Accepts vouchers', 'choice', 'everyone', ['Yes', 'No']),
      field('stage', 'Stage', 'choice', 'everyone', ['Contacted', 'Toured', 'Signed']),
      field('follow-up', 'Next follow-up', 'date'),
      field('owner-phone', 'Owner phone', 'phone', 'leads'),
    ]),
  ],
};

const WEEKLY_FOOD_DISTRIBUTION: WorkspacePack = {
  id: 'weekly-food-distribution',
  name: 'Weekly Food Distribution',
  blurb: 'Households, shelf stock, volunteer shifts, and pounds given out',
  iconId: 'pantry',
  colorId: 'finances',
  origin: {
    kind: 'nonprofit',
    orgName: 'Valley Harvest Pantry',
    city: 'Fresno, CA',
    verified: true,
  },
  review: { reviewedOn: '2026-11-04', usedBy: 9 },
  cards: [
    {
      key: 'households-this-week',
      title: 'Households this week',
      mark: 'bars',
      shape: 'Bars by distribution day',
      size: size(2, 1),
      iconId: 'users',
      reads: readsList('visits'),
    },
    {
      key: 'running-low',
      title: 'Running low',
      mark: 'table',
      shape: 'Table, fewest days left first',
      size: size(2, 1),
      iconId: 'package',
      reads: readsList('inventory'),
    },
    {
      key: 'saturday-shifts',
      title: 'Saturday volunteer shifts',
      mark: 'meters',
      shape: 'Meters by shift',
      size: size(1, 1),
      iconId: 'clipboard-list',
      reads: readsList('shifts'),
    },
    {
      key: 'pounds-vs-target',
      title: 'Pounds vs food bank target',
      mark: 'area',
      shape: 'Area by day, with pace',
      size: size(2, 1),
      iconId: 'truck',
      reads: readsList('distribution-log'),
    },
  ],
  lists: [
    list('visits', 'Visits', 'people', [
      field('date', 'Date', 'date'),
      field('household', 'Household', 'text', 'leads'),
      field('people', 'People served', 'number'),
    ]),
    list('inventory', 'Inventory', null, [
      field('item', 'Item'),
      field('on-hand', 'On hand', 'number'),
      field('counted', 'Last counted', 'date'),
    ]),
    list('shifts', 'Shifts', null, [
      field('date', 'Date', 'date'),
      field('role', 'Role'),
      field('spots', 'Spots', 'number'),
      field('filled', 'Filled', 'number'),
    ]),
    list('distribution-log', 'Distribution log', null, [
      field('date', 'Date', 'date'),
      field('pounds', 'Pounds', 'number'),
    ]),
  ],
};

/** The "Shared by nonprofits" group, in board order. TEST AND PREVIEW HARNESS ONLY. */
export const SHARED_PACK_FIXTURES: readonly WorkspacePack[] = [
  RAPID_REHOUSING,
  WEEKLY_FOOD_DISTRIBUTION,
  AFTER_SCHOOL_TUTORING,
];

/** Every pack the Store board shows: five from Mind Light, three shared. */
export const STORE_PACK_FIXTURES: readonly WorkspacePack[] = [
  ...MADE_BY_MIND_LIGHT_PACKS,
  ...SHARED_PACK_FIXTURES,
];

export const STORE_BOARD_SELECTED_ID = 'after-school-tutoring';

export const STORE_BOARD_AVAILABLE_RECORD_SETS: readonly RecordSetKey[] = ['people', 'programs'];

export const SAMPLE_DATA_MUST_NOT_APPEAR_IN_A_PACK: readonly string[] = [
  'J.M.',
  'A.R.',
  'Alder Court Apartments',
  'Ruiz Property Management',
  'Lakeshore Gardens',
  'Rice, 20 lb bags',
  'Infant formula',
  'Bayline Credit Union',
  'Ortega Family Foundation',
  'Weekend at a Carmel cottage',
  'A-1182',
  'P-0219',
  'Maya Okafor',
  'Rosa Delgado',
];

export const STORE_BOARD_EXPECTED_COPY = {
  intro:
    'Start from a workspace Mind Light or another nonprofit built. You get its cards and lists, never their data.',
  groupMindLight: 'Made by Mind Light',
  groupShared: 'Shared by nonprofits',
  sharedBy: 'Shared by Northgate Youth Partners, Oakland, CA',
  rowAuthor: 'by Northgate Youth Partners',
  rowUsedBy: 'Used by 22',
  firstMindLightBlurb: 'Visits, pounds given out, and shelf stock',
  searchLabel: 'Search workspaces',
  firstCardShape: 'Table, longest wait first, reads Students',
  firstCardSize: '2x1',
  verified: 'Verified nonprofit',
  reviewed: 'Reviewed Nov 18',
  usedBy: 'Used by 22 nonprofits',
  whatYouGet: 'What you get',
  cardCount: '4 cards',
  listsHeading: 'Lists it creates',
  listCount: '3 lists',
  studentsDescription: 'Name, grade, school, reading level, start date, tutor, guardian phone',
  studentsLock: 'Guardian phone: leads only',
  tutorsLock: 'Background check: admins only',
  structureOnly: 'Structure only. No students, names, notes, or numbers from Northgate are shared.',
  mapping:
    'Phil will map it to what you already have: your Programs and People records cover 2 of 3 lists.',
  previewCards: 'Preview cards',
  useThis: 'Use this workspace',
} as const;
