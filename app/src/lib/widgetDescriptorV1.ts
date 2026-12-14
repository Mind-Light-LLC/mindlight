/**
 * Widget descriptor v1, browser mirror of the types and closed lists in
 * `supabase/functions/_shared/widgets/descriptorV1.ts`.
 *
 * Cross-runtime imports are forbidden, so this restates the Edge contract the
 * way `src/features/phil/lam/schema/taskActionTypes.ts` restates `_shared/lam`.
 * The parser stays on Edge: a descriptor is only trusted after the server
 * parses it. `widgetDescriptorV1.parity.test.ts` reads the Edge file as text
 * and fails when the two stop agreeing.
 */
import type { ProgramSurfaceModuleType } from './programSurfaceV1';

export const WIDGET_DESCRIPTOR_VERSION = 1 as const;

export const WIDGET_KINDS = ['tool', 'task', 'kit', 'view'] as const;
/**
 * Every workspace surface takes widgets (decided 2026-10-08): the pill ids of
 * WORKSPACE_NAV_PILLS in src/features/phil/shell/navigation.ts, in rail order.
 */
export const WIDGET_TABS = [
  'home',
  'phil',
  'grants',
  'donors',
  'discovery-map',
  'programs',
  'financials',
  'events',
  'campaigns',
  'impact',
  'team',
  'verification',
] as const;
export const WIDGET_DEFAULT_LEVELS = ['suggest', 'approve'] as const;
export const WIDGET_TRIGGER_EVENTS = [
  'gift.received',
  'donor.lapsed',
  'fund.restriction_expiring',
  'grant.deadline_approaching',
  'grant.report_due',
  'event.rsvp_received',
  'event.ended',
  'team.member_joined',
  'map.donor_arrived',
  'case.intake_submitted',
  'verification.expiring',
  'verification.proof_completed',
  'disbursement.proof_locked',
] as const;
export const WIDGET_FORBIDS = [
  'send_email',
  'send_sms',
  'post_publicly',
  'move_money',
  'delete_records',
  'read_confidential_notes',
] as const;

export const WIDGET_VIEW_MARKS = [
  'gantt',
  'bars',
  'rings',
  'sankey',
  'funnel',
  'battery',
  'area',
  'meters',
  'table',
] as const;
export const WIDGET_VIEW_DATASETS = [
  'grants_portfolio',
  'grant_obligations',
  'donations_ledger',
  'donor_stewardship',
  'programs_enrollment',
  'pantry_inventory',
  'finance_cash_flow',
  'payroll_and_accounts',
  'cases_caseload',
  'eligibility_verifications',
  'proof_locked_disbursements',
  'audit_trail_receipts',
  'event_rsvps',
] as const;
export const WIDGET_VIEW_FIELDS = [
  'stage',
  'status',
  'funder_type',
  'amount',
  'deadline_at',
  'start_at',
  'due_at',
  'channel',
  'tier',
  'gift_at',
  'program_kind',
  'enrolled_count',
  'capacity_count',
  'stock_ratio',
  'category',
  'month',
  'net_amount',
  'runway_months',
  'department',
  'rsvp_count',
  'rsvp_at',
  'close_at',
] as const;
export const WIDGET_VIEW_AGGREGATIONS = ['count', 'sum', 'avg', 'ratio', 'schedule'] as const;
export const WIDGET_VIEW_WINDOWS = [
  'all_active',
  'next_90_days',
  'trailing_6_months',
  'fiscal_year',
  'this_month',
] as const;
export const WIDGET_VIEW_SPANS = ['standard', 'wide'] as const;
export const WIDGET_VIEW_DETAIL_LEVELS = ['summary', 'records'] as const;
export const WIDGET_VIEW_FILTER_OPS = ['eq', 'in', 'gte', 'lte'] as const;

export const WIDGET_LARGE_TASK_UNITS = 4;
export const WIDGET_TITLE_MIN = 3;
export const WIDGET_TITLE_MAX = 80;
export const WIDGET_SUMMARY_MAX = 240;
export const WIDGET_KIT_MAX_CHILDREN = 8;
export const WIDGET_VIEW_MAX_FILTERS = 4;

export type WidgetTab = (typeof WIDGET_TABS)[number];
export type WidgetDefaultLevel = (typeof WIDGET_DEFAULT_LEVELS)[number];
export type WidgetTriggerEvent = (typeof WIDGET_TRIGGER_EVENTS)[number];
export type WidgetForbid = (typeof WIDGET_FORBIDS)[number];
export type WidgetViewMark = (typeof WIDGET_VIEW_MARKS)[number];
export type WidgetViewDataset = (typeof WIDGET_VIEW_DATASETS)[number];
export type WidgetViewField = (typeof WIDGET_VIEW_FIELDS)[number];
export type WidgetViewAggregation = (typeof WIDGET_VIEW_AGGREGATIONS)[number];
export type WidgetViewWindow = (typeof WIDGET_VIEW_WINDOWS)[number];
export type WidgetViewSpan = (typeof WIDGET_VIEW_SPANS)[number];
export type WidgetViewDetailLevel = (typeof WIDGET_VIEW_DETAIL_LEVELS)[number];
export type WidgetViewFilterOp = (typeof WIDGET_VIEW_FILTER_OPS)[number];

export type WidgetTrigger = { schedule: string } | { event: WidgetTriggerEvent };
export type ViewFilterV1 = { field: WidgetViewField; op: WidgetViewFilterOp; value: string };

export type TaskDescriptorV1 = {
  version: typeof WIDGET_DESCRIPTOR_VERSION;
  kind: 'task';
  title: string;
  tab: WidgetTab;
  trigger: WidgetTrigger;
  reads: string[];
  actions: string[];
  forbids: WidgetForbid[];
  defaultLevel: WidgetDefaultLevel;
  units: number;
  summary: string;
};

export type ToolDescriptorV1 = {
  version: typeof WIDGET_DESCRIPTOR_VERSION;
  kind: 'tool';
  title: string;
  tab: WidgetTab;
  part: ProgramSurfaceModuleType;
  config: Record<string, unknown>;
};

export type ViewDescriptorV1 = {
  version: typeof WIDGET_DESCRIPTOR_VERSION;
  kind: 'view';
  title: string;
  tab: WidgetTab;
  mark: WidgetViewMark;
  dataset: WidgetViewDataset;
  aggregation: WidgetViewAggregation;
  groupBy?: WidgetViewField;
  metric: WidgetViewField;
  window: WidgetViewWindow;
  span: WidgetViewSpan;
  detailLevel: WidgetViewDetailLevel;
  filters: ViewFilterV1[];
  summary: string;
};

export type KitChildV1 = { key: string; descriptor: TaskDescriptorV1 | ToolDescriptorV1 };
export type KitConnectionV1 = { name: string; from: string; to: string };

export type KitDescriptorV1 = {
  version: typeof WIDGET_DESCRIPTOR_VERSION;
  kind: 'kit';
  title: string;
  tab: WidgetTab;
  children: KitChildV1[];
  connections: KitConnectionV1[];
};

export type WidgetDescriptorV1 =
  TaskDescriptorV1 | ToolDescriptorV1 | KitDescriptorV1 | ViewDescriptorV1;
