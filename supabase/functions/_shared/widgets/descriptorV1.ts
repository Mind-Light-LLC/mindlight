/**
 * Widget descriptor v1: the data that fully describes a widget without any of
 * its records (docs/product/task-rail/widget-model.md). Phil writes
 * descriptors, never code; this one parser is what the web app and Edge both
 * trust before a descriptor is installed, shared or run.
 *
 * The browser mirror is src/lib/widgetDescriptorV1.ts; the parity test there
 * reads this file as text, so keep the constant arrays as plain literals.
 */
import { LAM_ASSISTANT_ACTION_NAMES } from '../lam/assistantActionAllowlist.ts';
import {
  PROGRAM_SURFACE_MODULE_TYPES,
  type ProgramSurfaceModuleType,
} from '../programSurfaceV1.ts';
import { parseViewDescriptor } from './parseView.ts';

export const WIDGET_DESCRIPTOR_VERSION = 1 as const;

export const WIDGET_KINDS = ['tool', 'task', 'kit', 'view'] as const;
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
// prettier-ignore
export const WIDGET_TITLE_VERBS = [
  'brief', 'build', 'call', 'check', 'clear', 'collect', 'draft', 'find', 'flag',
  'follow', 'gather', 'invite', 'keep', 'match', 'onboard', 'prepare', 'remind',
  'renew', 'review', 'scan', 'schedule', 'spot', 'summarize', 'thank', 'track', 'welcome',
] as const;

// prettier-ignore
export const WIDGET_VIEW_MARKS = [
  'gantt', 'bars', 'rings', 'sankey', 'funnel', 'battery', 'area', 'meters', 'table',
] as const;
// prettier-ignore
export const WIDGET_VIEW_DATASETS = [
  'grants_portfolio', 'grant_obligations', 'donations_ledger', 'donor_stewardship',
  'programs_enrollment', 'pantry_inventory', 'finance_cash_flow', 'payroll_and_accounts',
  'cases_caseload', 'eligibility_verifications', 'proof_locked_disbursements',
  'audit_trail_receipts', 'event_rsvps',
] as const;
// prettier-ignore
export const WIDGET_VIEW_FIELDS = [
  'stage', 'status', 'funder_type', 'amount', 'deadline_at', 'start_at', 'due_at',
  'channel', 'tier', 'gift_at', 'program_kind', 'enrolled_count', 'capacity_count',
  'stock_ratio', 'category', 'month', 'net_amount', 'runway_months', 'department',
  'rsvp_count', 'rsvp_at', 'close_at',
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

export type ParseWidgetDescriptorResult = {
  descriptor: WidgetDescriptorV1 | null;
  issues: string[];
};

type ChildResult = { descriptor: TaskDescriptorV1 | ToolDescriptorV1 | null; issues: string[] };

const KIND_SET = new Set<string>(WIDGET_KINDS);
const TAB_SET = new Set<string>(WIDGET_TABS);
const LEVEL_SET = new Set<string>(WIDGET_DEFAULT_LEVELS);
const EVENT_SET = new Set<string>(WIDGET_TRIGGER_EVENTS);
const FORBID_SET = new Set<string>(WIDGET_FORBIDS);
const VERB_SET = new Set<string>(WIDGET_TITLE_VERBS);
const PART_SET = new Set<string>(PROGRAM_SURFACE_MODULE_TYPES);
const READ_PATH = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const CRON_FIELD = /^[0-9*/,-]+$/;
const KEY = /^[a-z][a-z0-9_-]{0,39}$/;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const labelled = (label: string, issues: string[]): string[] =>
  label ? issues.map((issue) => `${label}: ${issue}`) : issues;

function stringList(value: unknown, name: string, issues: string[]): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    issues.push(`${name} must be a list of strings.`);
    return [];
  }
  return [...new Set(value.map((entry: string) => entry.trim()).filter(Boolean))];
}

function parseHeader(raw: Record<string, unknown>, issues: string[]) {
  const title = text(raw.title);
  if (title.length < WIDGET_TITLE_MIN || title.length > WIDGET_TITLE_MAX)
    issues.push(`title must be ${WIDGET_TITLE_MIN} to ${WIDGET_TITLE_MAX} characters.`);
  const tab = text(raw.tab);
  if (!TAB_SET.has(tab)) issues.push(`tab "${tab}" is not one of ${WIDGET_TABS.join(', ')}.`);
  return { title, tab: tab as WidgetTab };
}

export function titleIssue(title: string): string | null {
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length < 2) return `title "${title}" needs a verb and an object.`;
  return VERB_SET.has(words[0].toLowerCase())
    ? null
    : `title "${title}" must start with a verb such as flag, thank, draft or scan.`;
}

export function cronIssue(schedule: string): string | null {
  const fields = schedule.split(/\s+/).filter(Boolean);
  return fields.length === 5 && fields.every((field) => CRON_FIELD.test(field))
    ? null
    : `schedule "${schedule}" must be five cron fields.`;
}

function parseTrigger(value: unknown, issues: string[]): WidgetTrigger | null {
  if (!isPlainObject(value)) {
    issues.push('trigger must be { schedule } or { event }.');
    return null;
  }
  const schedule = text(value.schedule);
  const event = text(value.event);
  if (schedule && event) {
    issues.push('trigger takes a schedule or an event, not both.');
    return null;
  }
  if (schedule) {
    const problem = cronIssue(schedule);
    if (problem) return (issues.push(problem), null);
    return { schedule: schedule.split(/\s+/).join(' ') };
  }
  if (EVENT_SET.has(event)) return { event: event as WidgetTriggerEvent };
  issues.push(event ? `trigger event "${event}" is not a known event.` : 'trigger is missing.');
  return null;
}

function parseTask(raw: Record<string, unknown>, label: string): ChildResult {
  const issues: string[] = [];
  const header = parseHeader(raw, issues);
  const titleProblem = header.title ? titleIssue(header.title) : null;
  if (titleProblem) issues.push(titleProblem);
  const trigger = parseTrigger(raw.trigger, issues);
  const reads = stringList(raw.reads, 'reads', issues);
  for (const path of reads) {
    if (!READ_PATH.test(path)) issues.push(`reads entry "${path}" must be a table.field path.`);
  }
  const actions = stringList(raw.actions, 'actions', issues);
  if (actions.length === 0) issues.push('actions must name at least one governed action.');
  for (const action of actions) {
    if (!LAM_ASSISTANT_ACTION_NAMES.has(action)) {
      issues.push(`action "${action}" is not in the governed action registry.`);
    }
  }
  const forbids = stringList(raw.forbids, 'forbids', issues);
  for (const forbid of forbids) {
    if (!FORBID_SET.has(forbid)) issues.push(`forbids entry "${forbid}" is not a known limit.`);
  }
  const level = text(raw.defaultLevel);
  if (!LEVEL_SET.has(level)) issues.push('defaultLevel must be suggest or approve.');
  const units = raw.units === undefined ? 1 : raw.units;
  if (units !== 1 && units !== WIDGET_LARGE_TASK_UNITS) {
    issues.push(`units must be 1, or ${WIDGET_LARGE_TASK_UNITS} for a large task.`);
  }
  const summary = text(raw.summary);
  if (!summary || summary.length > WIDGET_SUMMARY_MAX) {
    issues.push(`summary must be 1 to ${WIDGET_SUMMARY_MAX} characters.`);
  }
  if (issues.length || !trigger) return { descriptor: null, issues: labelled(label, issues) };
  return {
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'task',
      title: header.title,
      tab: header.tab,
      trigger,
      reads,
      actions,
      forbids: forbids as WidgetForbid[],
      defaultLevel: level as WidgetDefaultLevel,
      units: units as number,
      summary,
    },
    issues: [],
  };
}

function parseTool(raw: Record<string, unknown>, label: string): ChildResult {
  const issues: string[] = [];
  const header = parseHeader(raw, issues);
  const part = text(raw.part);
  if (!PART_SET.has(part)) issues.push(`part "${part}" is not a known part type.`);
  if (raw.config !== undefined && !isPlainObject(raw.config)) {
    issues.push('config must be an object.');
  }
  if (issues.length) return { descriptor: null, issues: labelled(label, issues) };
  return {
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'tool',
      title: header.title,
      tab: header.tab,
      part: part as ProgramSurfaceModuleType,
      config: isPlainObject(raw.config) ? raw.config : {},
    },
    issues: [],
  };
}

function parseChild(raw: unknown, label: string): ChildResult {
  if (!isPlainObject(raw)) {
    return { descriptor: null, issues: labelled(label, ['descriptor must be an object.']) };
  }
  const kind = text(raw.kind);
  if (kind === 'task') return parseTask(raw, label);
  if (kind === 'tool') return parseTool(raw, label);
  const reason =
    kind === 'kit' ? 'a kit cannot hold a kit.' : `kind "${kind}" is not tool or task.`;
  return { descriptor: null, issues: labelled(label, [reason]) };
}

function parseKit(raw: Record<string, unknown>): ParseWidgetDescriptorResult {
  const issues: string[] = [];
  const header = parseHeader(raw, issues);
  const childrenRaw = Array.isArray(raw.children) ? raw.children : [];
  if (childrenRaw.length === 0) issues.push('a kit needs at least one child.');
  if (childrenRaw.length > WIDGET_KIT_MAX_CHILDREN) {
    issues.push(`a kit holds at most ${WIDGET_KIT_MAX_CHILDREN} children.`);
  }
  const children: KitChildV1[] = [];
  for (const [index, entry] of childrenRaw.slice(0, WIDGET_KIT_MAX_CHILDREN).entries()) {
    const key = isPlainObject(entry) ? text(entry.key) : '';
    const label = `child ${index + 1}${key ? ` (${key})` : ''}`;
    const keyOk = KEY.test(key) && !children.some((child) => child.key === key);
    if (!keyOk) issues.push(`${label}: needs a unique lower-case key.`);
    const parsed = parseChild(isPlainObject(entry) ? entry.descriptor : undefined, label);
    issues.push(...parsed.issues);
    if (parsed.descriptor && keyOk) children.push({ key, descriptor: parsed.descriptor });
  }
  const keys = new Set(children.map((child) => child.key));
  const connections: KitConnectionV1[] = [];
  const connectionsRaw = Array.isArray(raw.connections) ? raw.connections : [];
  for (const [index, entry] of connectionsRaw.entries()) {
    const name = isPlainObject(entry) ? text(entry.name) : '';
    const from = isPlainObject(entry) ? text(entry.from) : '';
    const to = isPlainObject(entry) ? text(entry.to) : '';
    if (!name || !keys.has(from) || !keys.has(to) || from === to) {
      issues.push(`connection ${index + 1} needs a name and two different child keys.`);
      continue;
    }
    connections.push({ name, from, to });
  }
  if (issues.length) return { descriptor: null, issues };
  return {
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'kit',
      title: header.title,
      tab: header.tab,
      children,
      connections,
    },
    issues: [],
  };
}

export function parseWidgetDescriptorV1(raw: unknown): ParseWidgetDescriptorResult {
  if (!isPlainObject(raw)) return { descriptor: null, issues: ['descriptor must be an object.'] };
  const version = typeof raw.version === 'number' ? raw.version : Number(raw.version);
  if (version !== WIDGET_DESCRIPTOR_VERSION)
    return { descriptor: null, issues: [`version must be ${WIDGET_DESCRIPTOR_VERSION}.`] };
  const kind = text(raw.kind);
  if (!KIND_SET.has(kind))
    return {
      descriptor: null,
      issues: [`kind "${kind}" is not one of ${WIDGET_KINDS.join(', ')}.`],
    };
  if (kind === 'kit') return parseKit(raw);
  return kind === 'view' ? parseViewDescriptor(raw) : parseChild(raw, '');
}
