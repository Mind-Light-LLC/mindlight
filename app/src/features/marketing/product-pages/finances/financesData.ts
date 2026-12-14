/* Illustrative workspace data for the Finances page. Names and figures are
   examples, not claims; the shapes mirror the real Finance workspace. */

export const FINANCE_TABS = ['Overview', 'Money In', 'Spending', 'Funds', 'Reporting'] as const;
export type FinanceTab = (typeof FINANCE_TABS)[number];

export const DAYS_CASH = 142;

export const CASH_ROWS: [string, string][] = [
  ['Cash and equivalents', '$212,400'],
  ['Less donor restricted', '$64,000'],
  ['Available to operate', '$148,400'],
  ['Cash burn, monthly', '$31,300'],
  ['Expected within 30 days', '$25,000'],
];

export const NEEDS_YOU = [
  'Record your cash balances',
  'Code 4 transactions',
  'Thank 3 recent gifts',
];

export interface Gift {
  donor: string;
  source: string;
  date: string;
  type: string;
  amount: string;
}
// prettier-ignore
export const GIFTS: Gift[] = [
  { donor: 'Maria Chen', source: 'Online giving', date: 'Sep 20', type: 'One-time', amount: '$500' },
  { donor: 'The Ortega family', source: 'Check', date: 'Sep 18', type: 'One-time', amount: '$1,200' },
  { donor: 'Hometown Bank', source: 'Grants', date: 'Sep 1', type: 'Sponsorship', amount: '$12,000' },
  { donor: 'Tarvinder Singh', source: 'Donor-advised fund', date: 'Aug 30', type: 'DAF grant', amount: '$1,000' },
  { donor: 'Jordan Blake', source: 'Online giving', date: 'Sep 22', type: 'First gift', amount: '$50' },
];

export interface Expense {
  vendor: string;
  program: string;
  amount: string;
  state: 'Coded' | 'Flagged';
}
// prettier-ignore
export const EXPENSES: Expense[] = [
  { vendor: 'Sysco Foods', program: 'After-school meals', amount: '$4,120', state: 'Coded' },
  { vendor: 'Route fuel, Sept', program: 'Home delivery routes', amount: '$612', state: 'Coded' },
  { vendor: 'Elm Street Storage', program: 'Uncoded', amount: '$450', state: 'Flagged' },
  { vendor: 'Payroll, Sep 15', program: 'Split, 3 programs', amount: '$18,900', state: 'Coded' },
  { vendor: 'Print shop', program: 'Uncoded', amount: '$238', state: 'Flagged' },
];

export interface Fund {
  name: string;
  links: string;
  moneyIn: string;
  moneyOut: string;
  remaining: string;
}
// prettier-ignore
export const FUNDS: Fund[] = [
  { name: 'General operating', links: '', moneyIn: '$296,000', moneyOut: '$147,600', remaining: '$148,400' },
  { name: 'County Aging Services grant', links: '1 grant', moneyIn: '$60,000', moneyOut: '$41,000', remaining: '$19,000' },
  { name: 'Packard, after-school', links: '1 grant', moneyIn: '$45,000', moneyOut: '$12,000', remaining: '$33,000' },
  { name: 'Endowment', links: '', moneyIn: '$12,000', moneyOut: '$0', remaining: '$12,000' },
];

/* Money flow: sources on the left, restriction in the middle, destinations on
   the right. Paths are drawn in a 420 by 260 box. */
export interface FlowSource {
  id: string;
  name: string;
  amount: string;
  color: string;
}
export const FLOW_SOURCES: FlowSource[] = [
  { id: 'grants', name: 'Grants', amount: '$182K', color: '#9b59b6' },
  { id: 'donations', name: 'Donations', amount: '$137K', color: '#db2777' },
  { id: 'events', name: 'Events', amount: '$41K', color: '#f4703a' },
];
export type FlowBucket = 'restricted' | 'unrestricted';
export interface FlowPath {
  /** Source id, or null for a path from a bucket to a destination. */
  source: string | null;
  bucket: FlowBucket;
  d: string;
  width: number;
  /** Destination index, for bucket paths. */
  dest?: number;
}
// prettier-ignore
export const FLOW_PATHS: FlowPath[] = [
  { source: 'grants', bucket: 'restricted', d: 'M0 40 C 100 40, 100 60, 185 60', width: 18 },
  { source: 'grants', bucket: 'unrestricted', d: 'M0 40 C 100 40, 100 150, 185 150', width: 14 },
  { source: 'donations', bucket: 'unrestricted', d: 'M0 130 C 100 130, 100 176, 185 176', width: 20 },
  { source: 'donations', bucket: 'restricted', d: 'M0 130 C 100 130, 100 92, 185 92', width: 6 },
  { source: 'events', bucket: 'unrestricted', d: 'M0 220 C 100 220, 100 210, 185 210', width: 10 },
  { source: null, bucket: 'restricted', d: 'M235 76 C 320 76, 320 60, 420 60', width: 22, dest: 0 },
  { source: null, bucket: 'unrestricted', d: 'M235 160 C 320 160, 320 120, 420 120', width: 26, dest: 1 },
  { source: null, bucket: 'unrestricted', d: 'M235 200 C 320 200, 320 210, 420 210', width: 12, dest: 2 },
];
export const FLOW_DESTS = [
  { name: 'Programs, restricted', amount: '$64K' },
  { name: 'Programs, unrestricted', amount: '$207K' },
  { name: 'Overhead', amount: '$63K' },
];

export interface Report {
  id: string;
  name: string;
  sub: string;
  group: 'board' | 'donors' | 'irs';
  previewTitle: string;
  rows: { label: string; width: number; value: string }[];
  sources: string;
  gaps: string;
}
// prettier-ignore
export const REPORTS: Report[] = [
  { id: 'board', name: 'Board package', sub: 'Cash, budget vs actual, restricted funds, pipeline', group: 'board', previewTitle: 'Budget vs actual, year to date', rows: [{ label: 'Program spend', width: 78, value: '$271K' }, { label: 'Overhead', width: 18, value: '$63K' }, { label: 'Budget remaining', width: 34, value: '$118K' }], sources: 'ledger, fund balances, grants board', gaps: 'September bank not yet reconciled' },
  { id: 'bva', name: 'Budget vs Actual', sub: 'By program and by month', group: 'board', previewTitle: 'Variance by program', rows: [{ label: 'After-school meals', width: 92, value: '-$2.1K' }, { label: 'Home delivery', width: 70, value: '+$1.4K' }, { label: 'Youth mentoring', width: 40, value: '+$4.0K' }], sources: 'ledger, program budgets', gaps: 'none' },
  { id: 'restricted', name: 'Restricted funds', sub: 'What is held for whom', group: 'board', previewTitle: 'Restricted balances', rows: [{ label: 'County Aging', width: 40, value: '$19K' }, { label: 'Packard', width: 70, value: '$33K' }, { label: 'Endowment', width: 25, value: '$12K' }], sources: 'fund ledger', gaps: 'none' },
  { id: 'pipeline', name: 'Grant pipeline status', sub: 'Every award, deadline, and stage', group: 'board', previewTitle: 'Requested by stage', rows: [{ label: 'Drafting', width: 100, value: '$100K' }, { label: 'In review', width: 60, value: '$60K' }, { label: 'Researching', width: 25, value: '$25K' }], sources: 'grants board', gaps: 'none' },
  { id: 'donors', name: 'Donor relations report', sub: 'Retention, lapsed, year-end statements', group: 'donors', previewTitle: 'Retention by year', rows: [{ label: '2024', width: 58, value: '58%' }, { label: '2025', width: 63, value: '63%' }, { label: '2026 to date', width: 61, value: '61%' }], sources: 'donor records', gaps: 'gift history before 2021 not imported' },
  { id: 'tax', name: 'Tax summary', sub: 'What the 990 will need', group: 'irs', previewTitle: 'Form 990, Part IX preview', rows: [{ label: 'Program services', width: 78, value: '$271K' }, { label: 'Management', width: 14, value: '$49K' }, { label: 'Fundraising', width: 4, value: '$14K' }], sources: 'ledger, functional expense coding', gaps: '4 uncoded transactions' },
];
export const REPORT_GROUPS: { id: Report['group']; label: string }[] = [
  { id: 'board', label: 'For the board' },
  { id: 'donors', label: 'For donors' },
  { id: 'irs', label: 'For the IRS and auditors' },
];
export const REPORT_STEPS = [
  { text: 'Reading the ledger as of today', source: 'ledger' },
  { text: 'Checking fund restrictions', source: 'funds' },
  { text: 'Matching grants to program spend', source: 'grants' },
  { text: 'Writing the summary in plain language', source: 'Phil' },
];
/** Milliseconds per preparation step. Exported so tests can advance fake timers. */
export const REPORT_STEP_MS = 500;
