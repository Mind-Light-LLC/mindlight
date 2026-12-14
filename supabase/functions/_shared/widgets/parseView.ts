/**
 * Stateless view descriptor v1 parser (`kind: 'view'`).
 *
 * Enforces closed marks, datasets, fields, windows, and slug-only filter tokens
 * so no PII, UUID, email, or SQL expression can enter a saved or shared view.
 */
import {
  type ParseWidgetDescriptorResult,
  type ViewDescriptorV1,
  type ViewFilterV1,
  WIDGET_DESCRIPTOR_VERSION,
  WIDGET_SUMMARY_MAX,
  WIDGET_TABS,
  WIDGET_TITLE_MAX,
  WIDGET_TITLE_MIN,
  WIDGET_VIEW_AGGREGATIONS,
  WIDGET_VIEW_DATASETS,
  WIDGET_VIEW_DETAIL_LEVELS,
  WIDGET_VIEW_FIELDS,
  WIDGET_VIEW_FILTER_OPS,
  WIDGET_VIEW_MARKS,
  WIDGET_VIEW_MAX_FILTERS,
  WIDGET_VIEW_SPANS,
  WIDGET_VIEW_WINDOWS,
  type WidgetTab,
  type WidgetViewAggregation,
  type WidgetViewDataset,
  type WidgetViewDetailLevel,
  type WidgetViewField,
  type WidgetViewFilterOp,
  type WidgetViewMark,
  type WidgetViewSpan,
  type WidgetViewWindow,
} from './descriptorV1.ts';

function has(list: readonly string[], value: string): boolean {
  return list.includes(value);
}

const FILTER_SLUG = /^[a-z0-9_,.-]{1,48}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const EMAIL_SHAPE = /\S+@\S+\.\S+/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseViewDescriptor(raw: Record<string, unknown>): ParseWidgetDescriptorResult {
  const issues: string[] = [];
  const title = text(raw.title);
  if (title.length < WIDGET_TITLE_MIN || title.length > WIDGET_TITLE_MAX) {
    issues.push(`title must be ${WIDGET_TITLE_MIN} to ${WIDGET_TITLE_MAX} characters.`);
  }
  if (EMAIL_SHAPE.test(title)) issues.push('title must not contain an email address.');
  const tab = text(raw.tab);
  if (!has(WIDGET_TABS, tab)) issues.push(`tab "${tab}" is not one of ${WIDGET_TABS.join(', ')}.`);
  const mark = text(raw.mark);
  if (!has(WIDGET_VIEW_MARKS, mark)) issues.push(`mark "${mark}" is not a known chart mark.`);
  const dataset = text(raw.dataset);
  if (!has(WIDGET_VIEW_DATASETS, dataset)) {
    issues.push(`dataset "${dataset}" is not a known dataset.`);
  }
  const aggregation = text(raw.aggregation);
  if (!has(WIDGET_VIEW_AGGREGATIONS, aggregation)) {
    issues.push(`aggregation "${aggregation}" is not known.`);
  }
  const metric = text(raw.metric);
  if (!has(WIDGET_VIEW_FIELDS, metric))
    issues.push(`metric "${metric}" is not a known view field.`);
  const groupBy = raw.groupBy === undefined ? undefined : text(raw.groupBy);
  if (groupBy !== undefined && groupBy !== '' && !has(WIDGET_VIEW_FIELDS, groupBy)) {
    issues.push(`groupBy "${groupBy}" is not a known view field.`);
  }
  const win = text(raw.window);
  if (!has(WIDGET_VIEW_WINDOWS, win)) issues.push(`window "${win}" is not a known time window.`);
  const span = raw.span === undefined ? 'standard' : text(raw.span);
  if (!has(WIDGET_VIEW_SPANS, span)) issues.push('span must be standard or wide.');
  const detailLevel = raw.detailLevel === undefined ? 'summary' : text(raw.detailLevel);
  if (!has(WIDGET_VIEW_DETAIL_LEVELS, detailLevel)) {
    issues.push('detailLevel must be summary or records.');
  }

  const filters: ViewFilterV1[] = [];
  const filtersRaw = raw.filters === undefined ? [] : raw.filters;
  if (!Array.isArray(filtersRaw) || filtersRaw.length > WIDGET_VIEW_MAX_FILTERS) {
    issues.push(`filters must be a list of at most ${WIDGET_VIEW_MAX_FILTERS} entries.`);
  } else {
    for (const [idx, entry] of filtersRaw.entries()) {
      const f = isPlainObject(entry) ? text(entry.field) : '';
      const op = isPlainObject(entry) ? text(entry.op) : '';
      const val = isPlainObject(entry) ? text(entry.value) : '';
      if (!has(WIDGET_VIEW_FIELDS, f) || !has(WIDGET_VIEW_FILTER_OPS, op)) {
        issues.push(`filter ${idx + 1} needs a known field and op.`);
      } else if (UUID_SHAPE.test(val)) {
        issues.push(`filter ${idx + 1} cannot contain a UUID.`);
      } else if (!FILTER_SLUG.test(val)) {
        issues.push(`filter ${idx + 1} value must be a lowercase slug token.`);
      } else {
        filters.push({ field: f as WidgetViewField, op: op as WidgetViewFilterOp, value: val });
      }
    }
  }

  const summary = text(raw.summary);
  if (!summary || summary.length > WIDGET_SUMMARY_MAX) {
    issues.push(`summary must be 1 to ${WIDGET_SUMMARY_MAX} characters.`);
  } else if (EMAIL_SHAPE.test(summary)) {
    issues.push('summary must not contain an email address.');
  }

  if (issues.length) return { descriptor: null, issues };
  const view: ViewDescriptorV1 = {
    version: WIDGET_DESCRIPTOR_VERSION,
    kind: 'view',
    title,
    tab: tab as WidgetTab,
    mark: mark as WidgetViewMark,
    dataset: dataset as WidgetViewDataset,
    aggregation: aggregation as WidgetViewAggregation,
    ...(groupBy ? { groupBy: groupBy as WidgetViewField } : {}),
    metric: metric as WidgetViewField,
    window: win as WidgetViewWindow,
    span: span as WidgetViewSpan,
    detailLevel: detailLevel as WidgetViewDetailLevel,
    filters,
    summary,
  };
  return { descriptor: view, issues: [] };
}

/**
 * Card faces a person picks in chat, mapped onto the existing marks. A face is a
 * product word (Goal, Chart, Figure, Table); the mark is what the card draws.
 */
export const VIEW_FACE_MARKS = {
  goal: 'rings',
  chart: 'bars',
  figure: 'meters',
  table: 'table',
} as const satisfies Record<string, WidgetViewMark>;
export type ViewFace = keyof typeof VIEW_FACE_MARKS;

const FACE_KEYS = Object.keys(VIEW_FACE_MARKS) as ViewFace[];

export function markForFace(face: string): WidgetViewMark | null {
  const key = face.trim().toLowerCase();
  return FACE_KEYS.includes(key as ViewFace) ? VIEW_FACE_MARKS[key as ViewFace] : null;
}

export function faceForMark(mark: string): ViewFace | null {
  return FACE_KEYS.find((face) => VIEW_FACE_MARKS[face] === mark) ?? null;
}

type DatasetDefault = readonly [WidgetViewField, WidgetViewAggregation, WidgetViewMark];

/** What a card on each dataset measures when the draft names only the dataset. */
// prettier-ignore
const DATASET_DEFAULTS: Readonly<Record<WidgetViewDataset, DatasetDefault>> = {
  grants_portfolio: ['amount', 'sum', 'bars'],
  grant_obligations: ['due_at', 'schedule', 'gantt'],
  donations_ledger: ['amount', 'sum', 'bars'],
  donor_stewardship: ['amount', 'sum', 'bars'],
  programs_enrollment: ['enrolled_count', 'ratio', 'meters'],
  pantry_inventory: ['stock_ratio', 'avg', 'meters'],
  finance_cash_flow: ['net_amount', 'sum', 'area'],
  payroll_and_accounts: ['amount', 'sum', 'bars'],
  cases_caseload: ['enrolled_count', 'count', 'funnel'],
  eligibility_verifications: ['amount', 'count', 'funnel'],
  proof_locked_disbursements: ['amount', 'sum', 'bars'],
  audit_trail_receipts: ['amount', 'count', 'table'],
  event_rsvps: ['rsvp_count', 'ratio', 'rings'],
};

export type ComposeViewFallback = { title: string; tab: string; summary: string };

/**
 * Build a view descriptor from a loose staged draft, then run the strict parser.
 * Explicit draft fields win over a nested `descriptor` (so an edit to `dataset`
 * or `face` before approval takes effect), and the dataset supplies the metric,
 * aggregation and mark only when nothing else named them. A draft with no known
 * dataset fails the parse; the caller keeps its older shape in that case.
 */
export function composeViewDescriptor(
  raw: Record<string, unknown>,
  fallback: ComposeViewFallback,
): ParseWidgetDescriptorResult {
  const base =
    isPlainObject(raw.descriptor) && text(raw.descriptor.kind) === 'view' ? raw.descriptor : {};
  const pick = (key: string): unknown => (raw[key] !== undefined ? raw[key] : base[key]);
  const dataset = text(pick('dataset'));
  const defaults = has(WIDGET_VIEW_DATASETS, dataset)
    ? DATASET_DEFAULTS[dataset as WidgetViewDataset]
    : null;
  const mark =
    text(raw.mark) || markForFace(text(raw.face)) || text(base.mark) || (defaults?.[2] ?? '');
  return parseViewDescriptor({
    title: (text(pick('title')) || fallback.title).slice(0, WIDGET_TITLE_MAX),
    tab: text(pick('tab')) || fallback.tab,
    mark,
    dataset,
    aggregation: text(pick('aggregation')) || (defaults?.[1] ?? ''),
    groupBy: pick('groupBy'),
    metric: text(pick('metric')) || (defaults?.[0] ?? ''),
    window: text(pick('window')) || 'all_active',
    span: pick('span'),
    detailLevel: pick('detailLevel'),
    filters: pick('filters'),
    summary: (text(pick('summary')) || fallback.summary).slice(0, WIDGET_SUMMARY_MAX),
  });
}
