/**
 * The scripted content of the Learn more page. Everything here is an example,
 * labelled as one on the page: no number below describes a real organization.
 */

export interface PhilStep {
  label: string;
}

export interface PhilRun {
  id: string;
  ask: string;
  steps: PhilStep[];
  resultTitle: string;
  resultMeta: string;
  approveLabel: string;
}

export const PHIL_RUNS: PhilRun[] = [
  {
    id: 'board-report',
    ask: 'Put together the board report for this quarter.',
    steps: [
      { label: 'Reading finances for the quarter' },
      { label: 'Pulling program outcomes' },
      { label: 'Drafting the report' },
    ],
    resultTitle: 'Q3 board report, 8 pages',
    resultMeta: 'Draft ready for your review',
    approveLabel: 'Approve draft',
  },
  {
    id: 'thank-you-notes',
    ask: 'Write thank-you notes for last week’s donors.',
    steps: [
      { label: 'Finding gifts from last week' },
      { label: 'Reading each donor’s history' },
      { label: 'Writing twelve notes' },
    ],
    resultTitle: 'Twelve thank-you notes',
    resultMeta: 'Nothing sends until you say so.',
    approveLabel: 'Review and send',
  },
  {
    id: 'grant-report',
    ask: 'Draft the youth program grant report.',
    steps: [
      { label: 'Reading the grant terms' },
      { label: 'Counting people served' },
      { label: 'Matching spending to the budget' },
    ],
    resultTitle: 'Youth program grant report',
    resultMeta: 'Every figure links to its record',
    approveLabel: 'Approve draft',
  },
];

export type RoleId = 'ed' | 'finance' | 'development' | 'programs';

export interface RoleMetric {
  label: string;
  value: string;
  tab: 'Finances' | 'Donors' | 'Programs';
}

export interface WorkspaceRole {
  id: RoleId;
  name: string;
  opensOn: string;
  metrics: [RoleMetric, RoleMetric, RoleMetric];
}

export const ROLES: WorkspaceRole[] = [
  {
    id: 'ed',
    name: 'Executive Director',
    opensOn: 'The whole picture, one screen',
    metrics: [
      { label: 'Months of cash', value: '7.4', tab: 'Finances' },
      { label: 'Budget vs actual', value: '96%', tab: 'Finances' },
      { label: 'Donor retention', value: '61%', tab: 'Donors' },
    ],
  },
  {
    id: 'finance',
    name: 'Finance lead',
    opensOn: 'Finances first',
    metrics: [
      { label: 'Months of cash', value: '7.4', tab: 'Finances' },
      { label: 'Restricted funds unspent', value: '$84k', tab: 'Finances' },
      { label: 'Bills due this week', value: '9', tab: 'Finances' },
    ],
  },
  {
    id: 'development',
    name: 'Development',
    opensOn: 'Donors first',
    metrics: [
      { label: 'Donor retention', value: '61%', tab: 'Donors' },
      { label: 'Revenue to goal', value: '72%', tab: 'Donors' },
      { label: 'Lapsed donors', value: '38', tab: 'Donors' },
    ],
  },
  {
    id: 'programs',
    name: 'Program director',
    opensOn: 'Programs first',
    metrics: [
      { label: 'People served', value: '1,284', tab: 'Programs' },
      { label: 'Outcomes on track', value: '5 of 6', tab: 'Programs' },
      { label: 'Grant money left', value: '$46k', tab: 'Programs' },
    ],
  },
];

export type Autonomy = 'suggest' | 'approve' | 'auto';

export const AUTONOMY_LEVELS: { id: Autonomy; label: string; line: string }[] = [
  { id: 'suggest', label: 'Suggest', line: 'Suggest: Phil drafts, you send.' },
  { id: 'approve', label: 'Approve', line: 'Approve: Phil acts after one click.' },
  {
    id: 'auto',
    label: 'Auto',
    line: 'Auto: Phil acts within your limits. Anything that sends or spends waits for you.',
  },
];

export interface TaskCard {
  id: string;
  title: string;
  detail: string;
  initial: Autonomy;
}

export const TASKS: TaskCard[] = [
  {
    id: 'thank-yous',
    title: 'Donor thank-you notes',
    detail: 'A note for every gift, in your voice.',
    initial: 'suggest',
  },
  {
    id: 'categorize',
    title: 'Categorize transactions',
    detail: 'New transactions sorted to the right fund.',
    initial: 'auto',
  },
  {
    id: 'grant-deadlines',
    title: 'Grant deadline reminders',
    detail: 'A heads-up and a draft before each report is due.',
    initial: 'approve',
  },
];
