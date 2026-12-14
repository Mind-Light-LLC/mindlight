/**
 * Bounded, fail-soft object summary loaders for Phil perceive hydration.
 *
 * Reads `crm_contacts` (strictly non-PII aggregate columns only) and
 * `nonprofit_grants` (award terms, allowed cost categories, and reporting
 * obligations/deadlines). Kept separate from `perceivePort.ts` to respect the
 * modularity line budget while running concurrently in the perceive wave.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

const OBJECT_SUMMARY_CAP = 30;
const REPORTING_SUMMARY_MAX_CHARS = 220;

const DONOR_COLS =
  'id, nonprofit_id, donor_type, total_given, first_gift_date, last_gift_date, gift_count, created_at, updated_at';

const GRANT_COLS =
  'id, nonprofit_id, title, grant_name, funder_name, status, amount_requested, deadline, project_period_start, project_period_end, allowed_cost_categories, reporting_requirements, created_at, updated_at';

/** Bounded non-PII donor aggregate summary hydrated from `crm_contacts`. */
export interface PerceiveDonorSummary {
  id: string;
  donorType: string | null;
  totalGiven: number | null;
  giftCount: number | null;
  firstGiftDate: string | null;
  lastGiftDate: string | null;
}

/** Bounded grant award and reporting obligation summary hydrated from `nonprofit_grants`. */
export interface PerceiveGrantAward {
  id: string;
  title: string | null;
  funderName: string;
  status: string | null;
  amountRequested: number | null;
  deadline: string | null;
  projectPeriodStart: string | null;
  projectPeriodEnd: string | null;
  allowedCostCategories: ReadonlyArray<string>;
  reportingRequirementsSummary: string | null;
}

/** Non-empty cross-object summary additions attached to `PerceiveSnapshot`. */
export interface PerceiveObjectSummaries {
  donors?: ReadonlyArray<PerceiveDonorSummary>;
  grants?: ReadonlyArray<PerceiveGrantAward>;
}

interface QueryChain {
  order?: (col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) => QueryChain;
  limit?: (count: number) => unknown;
}

/** Read a finite number from an unknown value, defaulting to null. */
export function readNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Coerce a maybe-array Supabase data field into typed rows; `[]` on error/empty. */
export function rowsOf(result: { data: unknown; error: unknown }): Array<Record<string, unknown>> {
  return result.error || !Array.isArray(result.data)
    ? []
    : (result.data as Array<Record<string, unknown>>);
}

const numOrNull = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string' || !v.trim()) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
};

const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

const clipSummary = (text: string): string => {
  const norm = text.replace(/\s+/g, ' ').trim();
  return norm.length <= REPORTING_SUMMARY_MAX_CHARS
    ? norm
    : `${norm.slice(0, REPORTING_SUMMARY_MAX_CHARS - 3)}...`;
};

function firstText(obj: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const k of keys) {
    const val = strOrNull(obj[k]);
    if (val) return val;
  }
  return null;
}

function formatReportingItem(entry: unknown): string | null {
  if (typeof entry === 'string') return strOrNull(entry);
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const obj = entry as Record<string, unknown>;
  const name = firstText(obj, ['title', 'name', 'type', 'report_type', 'label', 'deliverable']);
  const freq = firstText(obj, ['frequency', 'schedule', 'cadence']);
  const due = firstText(obj, ['due_date', 'next_due_date', 'deadline', 'due']);
  const notes = firstText(obj, ['notes', 'summary', 'description']);
  const parts = [name, freq, due ? `due ${due}` : null, notes].filter(
    (p): p is string => p !== null,
  );
  if (parts.length > 0) return parts.join(', ');
  const kv = Object.entries(obj)
    .slice(0, 4)
    .flatMap(([k, v]) => (typeof v === 'string' || typeof v === 'number' ? [`${k}: ${v}`] : []));
  return kv.length > 0 ? kv.join(', ') : null;
}

/** Extract compact, human-readable reporting obligations and deadlines from `jsonb`. */
export function summarizeReportingRequirements(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    const clean = strOrNull(raw);
    return clean ? clipSummary(clean) : null;
  }
  if (Array.isArray(raw)) {
    const items = raw.slice(0, 4).flatMap((x) => {
      const s = formatReportingItem(x);
      return s ? [s] : [];
    });
    return items.length > 0 ? clipSummary(items.join('; ')) : null;
  }
  if (typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const parts: string[] = [];
  const head = formatReportingItem(obj);
  if (head) parts.push(head);
  for (const key of ['obligations', 'reports', 'requirements', 'deliverables', 'schedule_items']) {
    if (!Array.isArray(obj[key])) continue;
    for (const item of (obj[key] as unknown[]).slice(0, 4)) {
      const s = formatReportingItem(item);
      if (s && !parts.includes(s)) parts.push(s);
    }
  }
  if (parts.length === 0) {
    for (const [k, v] of Object.entries(obj).slice(0, 4)) {
      const s = formatReportingItem(v);
      if (s) parts.push(`${k}: ${s}`);
    }
  }
  return parts.length > 0 ? clipSummary(parts.join('; ')) : null;
}

function mapDonorSummary(row: Record<string, unknown>): PerceiveDonorSummary | null {
  const id = strOrNull(row.id);
  if (!id) return null;
  return {
    id,
    donorType: strOrNull(row.donor_type),
    totalGiven: numOrNull(row.total_given),
    giftCount: numOrNull(row.gift_count),
    firstGiftDate: strOrNull(row.first_gift_date),
    lastGiftDate: strOrNull(row.last_gift_date),
  };
}

function mapGrantAward(row: Record<string, unknown>): PerceiveGrantAward | null {
  const id = strOrNull(row.id);
  if (!id) return null;
  const cats = Array.isArray(row.allowed_cost_categories) ? row.allowed_cost_categories : [];
  return {
    id,
    title: strOrNull(row.title) ?? strOrNull(row.grant_name),
    funderName: strOrNull(row.funder_name) ?? 'Unknown funder',
    status: strOrNull(row.status),
    amountRequested: numOrNull(row.amount_requested),
    deadline: strOrNull(row.deadline),
    projectPeriodStart: strOrNull(row.project_period_start),
    projectPeriodEnd: strOrNull(row.project_period_end),
    allowedCostCategories: cats.map(strOrNull).filter((s): s is string => s !== null),
    reportingRequirementsSummary: summarizeReportingRequirements(row.reporting_requirements),
  };
}

async function queryObjectRows(
  run: () => QueryChain,
  orderCol: string,
): Promise<Array<Record<string, unknown>>> {
  try {
    const q = run();
    const ord =
      typeof q?.order === 'function'
        ? q.order(orderCol, { ascending: false, nullsFirst: false })
        : q;
    const req = typeof ord?.limit === 'function' ? ord.limit(OBJECT_SUMMARY_CAP) : ord;
    const res = await Promise.resolve(req).then(
      (r) => r,
      () => ({ data: null, error: true }),
    );
    if (!res || typeof res !== 'object') return [];
    const rec = res as { data?: unknown; error?: unknown };
    return rowsOf({ data: rec.data ?? null, error: rec.error ?? null });
  } catch {
    return [];
  }
}

/** Concurrently load bounded donor and grant award summaries, fail-soft on test fakes. */
export async function loadPerceiveObjectSummaries(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<PerceiveObjectSummaries> {
  const donorsQ = () =>
    client
      .from('crm_contacts')
      .select(DONOR_COLS)
      .eq('nonprofit_id', nonprofitId) as unknown as QueryChain;
  const grantsQ = () =>
    client
      .from('nonprofit_grants')
      .select(GRANT_COLS)
      .eq('nonprofit_id', nonprofitId) as unknown as QueryChain;
  const [donorRows, grantRows] = await Promise.all([
    queryObjectRows(donorsQ, 'total_given'),
    queryObjectRows(grantsQ, 'updated_at'),
  ]);
  const donors = donorRows
    .map(mapDonorSummary)
    .filter((d): d is PerceiveDonorSummary => d !== null);
  const grants = grantRows.map(mapGrantAward).filter((g): g is PerceiveGrantAward => g !== null);
  return {
    ...(donors.length > 0 ? { donors } : {}),
    ...(grants.length > 0 ? { grants } : {}),
  };
}
