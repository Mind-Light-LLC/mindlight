/* Illustrative workspace data for the Grants page. Names and figures are
   examples, not claims; the shapes mirror the real Timeline board. */

export type GrantStatus =
  'Researching' | 'Drafting' | 'In review' | 'Submitted' | 'Awarded' | 'Declined';

export interface GrantCard {
  id: string;
  title: string;
  status: GrantStatus;
  funder: string;
  amount: string;
  due: string;
  dueTone: 'soon' | 'later' | 'closed';
  answered: number;
  questions: number;
  /** Trail dots done, of Requirements, Write, Green light, Submit and Export, Hear back. */
  trailDone: number;
  next: string;
  open: boolean;
}

export const GRANT_FILTERS = [
  'All',
  'Still open',
  'Researching',
  'Drafting',
  'In review',
  'Submitted',
  'Awarded',
] as const;
export type GrantFilter = (typeof GRANT_FILTERS)[number];

export const TRAIL_STEPS = [
  'Requirements',
  'Write',
  'Green light',
  'Submit and Export',
  'Hear back',
];

// prettier-ignore
export const GRANT_CARDS: GrantCard[] = [
  { id: 'packard', title: 'Packard Foundation proposal', status: 'Drafting', funder: 'David and Lucile Packard Foundation', amount: '$100,000', due: 'Due in 18 days', dueTone: 'soon', answered: 7, questions: 12, trailDone: 2, next: 'Start writing', open: true },
  { id: 'riverside', title: 'Riverside Community Foundation', status: 'Researching', funder: 'Riverside Community Foundation', amount: '$25,000', due: 'Due October 15', dueTone: 'later', answered: 1, questions: 12, trailDone: 1, next: 'Check eligibility', open: true },
  { id: 'county', title: 'County Aging Services renewal', status: 'In review', funder: 'County Aging Services', amount: '$60,000', due: 'Due November 1', dueTone: 'later', answered: 9, questions: 9, trailDone: 3, next: 'Send for a green light', open: true },
  { id: 'hometown', title: 'Hometown Bank community fund', status: 'Awarded', funder: 'Hometown Bank', amount: '$12,000', due: 'Closed 40 days ago', dueTone: 'closed', answered: 6, questions: 6, trailDone: 5, next: 'Wait to hear back', open: false },
];

export const matchesFilter = (card: GrantCard, filter: GrantFilter): boolean =>
  filter === 'All' || (filter === 'Still open' ? card.open : card.status === filter);

export interface FunderReason {
  text: string;
  source: string;
}
export interface Funder {
  id: string;
  name: string;
  meta: string;
  fit: number;
  deadline: string;
  reasons: FunderReason[];
}

// prettier-ignore
export const FUNDERS: Funder[] = [
  { id: 'riverside', name: 'Riverside Community Foundation', meta: 'Community foundation, Riverside County', fit: 92, deadline: 'Deadline October 15', reasons: [
    { text: 'Funds after-school nutrition in your county; 4 of its last 10 awards went to programs like yours.', source: '990-PF, 2024' },
    { text: 'Your 78% program ratio is above the 70% floor named in its guidelines.', source: 'Guidelines, p. 3' },
    { text: 'Requests $25,000 to $50,000, which matches your ask history.', source: 'Grants list' } ] },
  { id: 'packard', name: 'David and Lucile Packard Foundation', meta: 'Private foundation, national', fit: 81, deadline: 'Rolling', reasons: [
    { text: 'Children and families is a named priority area for 2026.', source: 'Priorities page' },
    { text: 'Accepts unsolicited letters of inquiry from organizations under $2M.', source: 'How to apply' },
    { text: 'Two awards in your state last year; none yet in your county.', source: '990-PF, 2024' } ] },
  { id: 'hometown', name: 'Hometown Bank community fund', meta: 'Corporate giving, local', fit: 74, deadline: 'Quarterly', reasons: [
    { text: 'Funded your fall gala sponsorship in 2025, so the relationship exists.', source: 'Your records' },
    { text: 'Prefers programs with a volunteer component; you log 42 volunteers.', source: 'Program page' },
    { text: 'Smaller awards, $5,000 to $15,000.', source: 'Grants list' } ] },
  { id: 'arts', name: 'State Arts Council', meta: 'Government, state', fit: 38, deadline: 'March 1', reasons: [
    { text: 'Arts programming is a small part of your work, so the fit is weak.', source: 'Your programs' },
    { text: 'Requires a matching grant you have not recorded.', source: 'Guidelines, p. 7' },
    { text: 'Worth a look only if the mentoring program adds an arts track.', source: 'Phil' } ] },
];

export type DeadlineStage = 'R' | 'G' | 'S';
export const STAGE_NAMES: Record<DeadlineStage, string> = {
  R: 'Internal review',
  G: 'Green light',
  S: 'Submit',
};
export interface Deadline {
  id: string;
  grant: string;
  stage: DeadlineStage;
  /** ISO date, local. */
  date: string;
  next: string;
}

/** The illustrative "today" every date on the timeline is measured from. */
export const TIMELINE_TODAY = '2026-09-24';

// prettier-ignore
export const DEADLINES: Deadline[] = [
  { id: 'hometown-s', grant: 'Hometown Bank community fund', stage: 'S', date: '2026-08-14', next: 'Wait to hear back' },
  { id: 'packard-r', grant: 'Packard Foundation proposal', stage: 'R', date: '2026-10-02', next: 'Finish the last 5 answers' },
  { id: 'riverside-s', grant: 'Riverside Community Foundation', stage: 'S', date: '2026-10-15', next: 'Check eligibility' },
  { id: 'county-g', grant: 'County Aging Services renewal', stage: 'G', date: '2026-10-24', next: 'Send for a green light' },
  { id: 'county-s', grant: 'County Aging Services renewal', stage: 'S', date: '2026-11-01', next: 'Submit it' },
  { id: 'arts-r', grant: 'State Arts Council', stage: 'R', date: '2026-12-10', next: 'Decide whether to apply' },
];

export const DRAFT_QUESTION =
  'Describe the population you serve and the outcomes you measured last year.';

export const DRAFT_TEXT =
  'Last year, Community Kitchen served 1,240 households across three neighborhoods, up from 960 the year before [1]. Of the 412 families enrolled in the after-school meals program, 86% stayed enrolled through the school year, and every child received at least one hot meal on each program day [2]. Our 2025 audit records $184,000 in program spending, 78% of total expenses [3].';

export interface DraftSource {
  id: number;
  label: string;
  title: string;
  meta: string;
}
export const DRAFT_SOURCES: DraftSource[] = [
  {
    id: 1,
    label: '[1] Annual report 2025',
    title: 'Annual report 2025',
    meta: 'Files, uploaded May 3, page 4',
  },
  {
    id: 2,
    label: '[2] After-school meals program',
    title: 'After-school meals',
    meta: 'Programs, 412 enrolled, retention 86%',
  },
  {
    id: 3,
    label: '[3] Audit, FY2025',
    title: 'Audited financials FY2025',
    meta: 'Finance, Reporting, Statements',
  },
];
