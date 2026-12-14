/**
 * Typo-tolerant natural-language intent inference and editorial title synthesis
 * for Build with Phil custom workspace cards.
 */
import {
  WIDGET_DESCRIPTOR_VERSION,
  type ViewDescriptorV1,
  type WidgetTab,
  type WidgetViewAggregation,
  type WidgetViewDataset,
  type WidgetViewDetailLevel,
  type WidgetViewMark,
  type WidgetViewSpan,
  type WidgetViewWindow,
} from '../widgetDescriptorV1';
import { VIEW_DATASET_CATALOG } from './viewSpecCatalog';

export interface InferredViewIntent {
  dataset: WidgetViewDataset;
  mark: WidgetViewMark;
  targetTab: WidgetTab;
  routedCrossTab: boolean;
  detailLevel: WidgetViewDetailLevel;
  title: string;
  descriptor: ViewDescriptorV1;
}

const RECORD_DETAIL_RE =
  /\b(names?|who\s+gave|individual|every\s+donor|each\s+donor|emails?|notes?|line[- ]?items?|addresses|phone|salaries|pay\s+rates?|top\s+donors?|roster|contacts?|evidence|paystubs?|tax\s+returns?|bank\s+statements?|household\s+members?)\b/i;

const tabFallback: Partial<Record<WidgetTab, WidgetViewDataset>> = {
  donors: 'donations_ledger',
  programs: 'programs_enrollment',
  financials: 'finance_cash_flow',
  verification: 'eligibility_verifications',
};

function detectDataset(p: string, activeTab: WidgetTab): WidgetViewDataset {
  if (/\b(proof[- ]locked|disbursements?|dual[- ]control|dual[- ]approv\w*)\b/i.test(p))
    return 'proof_locked_disbursements';
  if (
    /\b(audit[- ]trail|audit\s+receipts?|receipt\s+hash(?:es)?|tamper[- ]evident|compliance\s+receipts?)\b/i.test(
      p,
    )
  )
    return 'audit_trail_receipts';
  if (
    /\b(income[- ]bands?|ami\s+bands?|eligibility\s+verifications?|good[- ]through|recertificat\w*|verification\s+proofs?|income[- ]verification)\b/i.test(
      p,
    )
  )
    return 'eligibility_verifications';
  if (
    /\b(case[-_\s]*(?:notes?|records?|files?|intakes?)|caseloads?|casework\w*|household\s+(?:cases?|intakes?|files?|records?))\b/i.test(
      p,
    )
  )
    return 'cases_caseload';
  if (/\b(payrolls?|salaries|wages|bank|ach)\b/i.test(p)) return 'payroll_and_accounts';
  if (/\b(donors?|donations?|gifts?|giving|pledg|stewardship|supporters?)\b/i.test(p))
    return /\b(retention|lybunt|sybunt|lapsed|stewardship|tiers?|recurring)\b/i.test(p)
      ? 'donor_stewardship'
      : 'donations_ledger';
  if (/\b(pantry|shel(?:f|ves)|inventor|supplies|stock)\b/i.test(p)) return 'pantry_inventory';
  if (/\b(programs?|cohorts?|enrollments?|attendance|participants?|waitlist)\b/i.test(p))
    return 'programs_enrollment';
  if (/\b(runway|cash|burn|expenses?|revenues?|budget|reserves?)\b/i.test(p))
    return 'finance_cash_flow';
  if (/\b(obligations?|reports?\s+due|compliance|deliverables?)\b/i.test(p))
    return 'grant_obligations';
  if (/\b(grants?|funders?|foundations?|awards?|lois?|proposals?|rfps?|renewals?)\b/i.test(p))
    return 'grants_portfolio';
  return tabFallback[activeTab] ?? 'grants_portfolio';
}

const MARK_RULES: readonly [RegExp, WidgetViewMark][] = [
  [/\b(gantt?|gnatt|timeline|roadmap|schedule|milestones?)\b/i, 'gantt'],
  [/\b(sankey|sanky|flow)\b/i, 'sankey'],
  [/\b(rings?|dough?nut|pie|concentric|goal)\b/i, 'rings'],
  [/\b(funnel|pipeline|conversion|progression)\b/i, 'funnel'],
  [/\b(battery|runway|reserve\s+gauge)\b/i, 'battery'],
  [/\b(area|sparkline|trend|trajectory|curve)\b/i, 'area'],
  [/\b(meters?|progress|shelf|capacity|utilization|fill)\b/i, 'meters'],
  [/\b(table|ledger|roster|spreadsheet|line[- ]?items?|rows|list)\b/i, 'table'],
  [/\b(bars?|histogram|columns?|monthly|breakdown)\b/i, 'bars'],
];

const DEFAULT_MARK: Partial<Record<WidgetViewDataset, WidgetViewMark>> = {
  pantry_inventory: 'meters',
  finance_cash_flow: 'area',
  grant_obligations: 'gantt',
  eligibility_verifications: 'meters',
  proof_locked_disbursements: 'table',
  audit_trail_receipts: 'table',
};

const detectMark = (p: string, ds: WidgetViewDataset): WidgetViewMark =>
  MARK_RULES.find(([re]) => re.test(p))?.[1] ?? DEFAULT_MARK[ds] ?? 'bars';

const WIDE_MARKS = new Set<WidgetViewMark>(['gantt', 'sankey', 'table', 'bars']);

const DEFAULT_TITLES: Readonly<Record<WidgetViewDataset, string>> = {
  grants_portfolio: 'Grant portfolio',
  grant_obligations: 'Grant obligations',
  donations_ledger: 'Donor giving',
  donor_stewardship: 'Donor stewardship',
  programs_enrollment: 'Program enrollment',
  pantry_inventory: 'Pantry inventory',
  finance_cash_flow: 'Cash flow overview',
  payroll_and_accounts: 'Payroll and accounts',
  cases_caseload: 'Active caseload',
  eligibility_verifications: 'Income band verifications',
  proof_locked_disbursements: 'Proof-locked disbursements',
  audit_trail_receipts: 'Audit trail receipts',
  event_rsvps: 'Event RSVPs',
};

export function inferPromptViewIntent(prompt: string, activeTab: WidgetTab): InferredViewIntent {
  const dataset = detectDataset(prompt, activeTab);
  const meta = VIEW_DATASET_CATALOG[dataset];
  const mark = detectMark(prompt, dataset);
  const detailLevel: WidgetViewDetailLevel = RECORD_DETAIL_RE.test(prompt) ? 'records' : 'summary';
  const targetTab: WidgetTab = activeTab === 'home' ? 'home' : meta.homeTab;
  const routedCrossTab = activeTab !== 'home' && activeTab !== meta.homeTab;
  const title =
    dataset === 'grants_portfolio' && mark === 'gantt' ? 'Grant timeline' : DEFAULT_TITLES[dataset];
  const aggregation: WidgetViewAggregation =
    mark === 'gantt' ? 'schedule' : mark === 'meters' || mark === 'rings' ? 'ratio' : 'sum';
  const window: WidgetViewWindow = /\b(90\s*days|quarter|upcoming)\b/i.test(prompt)
    ? 'next_90_days'
    : /\b(6\s*months|half\s*year)\b/i.test(prompt)
      ? 'trailing_6_months'
      : /\b(this\s*month|weekly)\b/i.test(prompt)
        ? 'this_month'
        : 'fiscal_year';
  const span: WidgetViewSpan = WIDE_MARKS.has(mark) ? 'wide' : 'standard';

  const descriptor: ViewDescriptorV1 = {
    version: WIDGET_DESCRIPTOR_VERSION,
    kind: 'view',
    title,
    tab: targetTab,
    mark,
    dataset,
    aggregation,
    groupBy: meta.defaultGroupBy,
    metric: meta.defaultMetric,
    window,
    span,
    detailLevel,
    filters: [],
    summary: `${title} grounded in ${meta.groundedLabel.toLowerCase()}.`,
  };
  return { dataset, mark, targetTab, routedCrossTab, detailLevel, title, descriptor };
}
