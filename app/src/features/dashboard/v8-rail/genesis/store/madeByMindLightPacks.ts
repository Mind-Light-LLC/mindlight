import type { WorkspacePack } from './packModel';
import { field, list, readsList, readsRecord, size } from './packBuilders';

const MIND_LIGHT: WorkspacePack['origin'] = { kind: 'mind_light' };

/** Food Pantry. Structure derived from the Food Distribution example, generalized. */
const FOOD_PANTRY: WorkspacePack = {
  id: 'food-pantry',
  name: 'Food Pantry',
  blurb: 'Visits, pounds given out, and shelf stock',
  iconId: 'pantry',
  colorId: 'gold',
  origin: MIND_LIGHT,
  review: null,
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
      key: 'pounds-given-out',
      title: 'Pounds given out',
      mark: 'area',
      shape: 'Area by day',
      size: size(2, 1),
      iconId: 'trending-up',
      reads: readsList('distribution-log'),
    },
    {
      key: 'volunteer-shifts',
      title: 'Volunteer shifts',
      mark: 'meters',
      shape: 'Meters by shift',
      size: size(1, 1),
      iconId: 'clipboard-list',
      reads: readsList('shifts'),
    },
  ],
  lists: [
    list('visits', 'Visits', 'people', [
      field('date', 'Date', 'date'),
      field('household', 'Household'),
      field('people', 'People served', 'number'),
      field('pounds', 'Pounds', 'number'),
    ]),
    list('inventory', 'Inventory', null, [
      field('item', 'Item'),
      field('on-hand', 'On hand', 'number'),
      field('weekly-use', 'Weekly use', 'number'),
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
      field('source', 'Source', 'choice', 'everyone', ['Food bank', 'Donation', 'Purchase']),
    ]),
  ],
};

/** Case Management starter pack. */
const CASE_MANAGEMENT: WorkspacePack = {
  id: 'case-management',
  name: 'Case Management',
  blurb: 'Intake, active cases, and the waitlist',
  iconId: 'cases',
  colorId: 'cases',
  origin: MIND_LIGHT,
  review: null,
  cards: [
    {
      key: 'applications-by-stage',
      title: 'Applications by stage',
      mark: 'funnel',
      shape: 'Funnel by stage',
      size: size(2, 1),
      iconId: 'list-checks',
      reads: readsList('cases'),
    },
    {
      key: 'active-cases',
      title: 'Active cases',
      mark: 'table',
      shape: 'Table, longest open first',
      size: size(2, 1),
      iconId: 'clipboard-list',
      reads: readsList('cases'),
    },
    {
      key: 'waitlist',
      title: 'Waitlist',
      mark: 'table',
      shape: 'Table, longest wait first',
      size: size(1, 1),
      iconId: 'hourglass',
      reads: readsList('cases'),
    },
    {
      key: 'people-enrolled',
      title: 'People enrolled',
      mark: 'meters',
      shape: 'Meters by program',
      size: size(1, 1),
      iconId: 'users',
      reads: readsRecord('people'),
    },
  ],
  lists: [
    list('cases', 'Cases', 'cases', [
      field('person', 'Person'),
      field('stage', 'Stage', 'choice', 'everyone', [
        'Submitted',
        'Documents',
        'Approved',
        'Closed',
      ]),
      field('opened', 'Opened', 'date'),
      field('caseworker', 'Caseworker'),
      field('notes', 'Notes', 'long_text', 'program_staff'),
    ]),
  ],
};

/** Housing Support starter pack. */
const HOUSING_SUPPORT: WorkspacePack = {
  id: 'housing-support',
  name: 'Housing Support',
  blurb: 'Placements, landlords, and rent help',
  iconId: 'housing',
  colorId: 'cyan',
  origin: MIND_LIGHT,
  review: null,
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
      key: 'landlords-to-call',
      title: 'Landlords to call',
      mark: 'table',
      shape: 'Table, quiet longest first',
      size: size(2, 1),
      iconId: 'landmark',
      reads: readsList('landlords'),
    },
    {
      key: 'placements-vs-goal',
      title: 'Placements vs goal',
      mark: 'meters',
      shape: 'Meters by contract',
      size: size(1, 1),
      iconId: 'trending-up',
      reads: readsRecord('cases'),
    },
    {
      key: 'rent-help-paid',
      title: 'Rent help paid',
      mark: 'sankey',
      shape: 'Sankey from grant to household',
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
      field('stage', 'Stage', 'choice', 'everyone', ['Contacted', 'Toured', 'Signed']),
      field('follow-up', 'Next follow-up', 'date'),
      field('owner-phone', 'Owner phone', 'phone', 'leads'),
    ]),
  ],
};

/** Youth Arts starter pack. */
const YOUTH_ARTS: WorkspacePack = {
  id: 'youth-arts',
  name: 'Youth Arts',
  blurb: 'Classes, attendance, and showcases',
  iconId: 'arts',
  colorId: 'donors',
  origin: MIND_LIGHT,
  review: null,
  cards: [
    {
      key: 'class-attendance',
      title: 'Class attendance',
      mark: 'bars',
      shape: 'Bars by week',
      size: size(2, 1),
      iconId: 'calendar-days',
      reads: readsList('attendance'),
    },
    {
      key: 'showcase-countdown',
      title: 'Showcase countdown',
      mark: 'gantt',
      shape: 'Timeline by showcase',
      size: size(2, 1),
      iconId: 'clock',
      reads: readsList('showcases'),
    },
    {
      key: 'students-enrolled',
      title: 'Students enrolled',
      mark: 'rings',
      shape: 'Rings by class',
      size: size(1, 1),
      iconId: 'users',
      reads: readsList('classes'),
    },
  ],
  lists: [
    list('classes', 'Classes', 'programs', [
      field('name', 'Class'),
      field('teacher', 'Teacher'),
      field('capacity', 'Capacity', 'number'),
      field('weekday', 'Weekday', 'choice', 'everyone', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
    ]),
    list('attendance', 'Attendance', null, [
      field('date', 'Date', 'date'),
      field('student', 'Student'),
      field('class', 'Class'),
      field('present', 'Present', 'choice', 'everyone', ['Yes', 'No']),
    ]),
    list('showcases', 'Showcases', 'events', [
      field('name', 'Showcase'),
      field('date', 'Date', 'date'),
      field('venue', 'Venue'),
    ]),
  ],
};

/** Community Clinic starter pack. */
const COMMUNITY_CLINIC: WorkspacePack = {
  id: 'community-clinic',
  name: 'Community Clinic',
  blurb: 'Visits, referrals, and follow-ups',
  iconId: 'health',
  colorId: 'programs',
  origin: MIND_LIGHT,
  review: null,
  cards: [
    {
      key: 'visits-this-week',
      title: 'Visits this week',
      mark: 'bars',
      shape: 'Bars by day',
      size: size(2, 1),
      iconId: 'calendar-days',
      reads: readsList('visits'),
    },
    {
      key: 'referrals-waiting',
      title: 'Referrals waiting',
      mark: 'table',
      shape: 'Table, longest wait first',
      size: size(2, 1),
      iconId: 'hourglass',
      reads: readsList('referrals'),
    },
    {
      key: 'follow-ups-due',
      title: 'Follow-ups due',
      mark: 'table',
      shape: 'Table, due soonest first',
      size: size(1, 1),
      iconId: 'list-checks',
      reads: readsList('visits'),
    },
  ],
  lists: [
    list('visits', 'Visits', 'people', [
      field('date', 'Date', 'date'),
      field('patient', 'Patient'),
      field('reason', 'Reason', 'choice', 'everyone', ['Checkup', 'Follow-up', 'Urgent']),
      field('follow-up', 'Follow-up due', 'date'),
      field('clinical-note', 'Clinical note', 'long_text', 'leads'),
    ]),
    list('referrals', 'Referrals', null, [
      field('patient', 'Patient'),
      field('sent-to', 'Sent to'),
      field('sent', 'Date sent', 'date'),
      field('status', 'Status', 'choice', 'everyone', ['Sent', 'Seen', 'Closed']),
    ]),
  ],
};

/** The "Made by Mind Light" group, in board order. Production data. */
export const MADE_BY_MIND_LIGHT_PACKS: readonly WorkspacePack[] = [
  FOOD_PANTRY,
  CASE_MANAGEMENT,
  HOUSING_SUPPORT,
  YOUTH_ARTS,
  COMMUNITY_CLINIC,
];
