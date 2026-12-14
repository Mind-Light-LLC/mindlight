/**
 * Row normalization and summary-group aggregation for custom Phil view cards.
 *
 * Uses structural types matching `ViewDescriptorV1` so custom view cards evaluate
 * deterministically across all 9 marks and strip record-level PII in summary mode.
 */
import { type EventRsvpViewRow, normalizeEventRows } from './viewEventsDataset';

export type { EventRsvpViewRow };

// prettier-ignore
export const VIEW_MARK_KINDS = [
  'gantt', 'bars', 'rings', 'sankey', 'funnel', 'battery', 'area', 'meters', 'table',
] as const;
// prettier-ignore
export const VIEW_DATASET_KINDS = [
  'grants_portfolio', 'grant_obligations', 'donations_ledger', 'donor_stewardship',
  'programs_enrollment', 'pantry_inventory', 'finance_cash_flow', 'payroll_and_accounts',
  'cases_caseload', 'eligibility_verifications', 'proof_locked_disbursements', 'audit_trail_receipts',
  'event_rsvps',
] as const;

export type ViewMarkKind = (typeof VIEW_MARK_KINDS)[number];
export type ViewDatasetKind = (typeof VIEW_DATASET_KINDS)[number];
export type ViewDetailLevelKind = 'summary' | 'records';
export type ViewerScopeKind =
  'all_allowed' | 'staff_and_up' | 'directors_and_up' | 'leadership_only';

export interface ViewRenderDescriptor {
  title: string;
  mark: ViewMarkKind;
  dataset: ViewDatasetKind;
  detailLevel: ViewDetailLevelKind;
  span?: 'standard' | 'wide';
  summary?: string;
}

export interface GrantViewRow {
  id: string;
  title: string;
  funderName: string;
  stage: string;
  status: string;
  amount: number;
  startAt?: string | null;
  deadlineAt?: string | null;
}

export interface DonationViewRow {
  id: string;
  donorName: string;
  amount: number;
  channel: string;
  tier: string;
  giftAt?: string | null;
}

export interface ProgramViewRow {
  id: string;
  name: string;
  programKind: string;
  category?: string;
  enrolledCount: number;
  capacityCount: number;
  stockRatio?: number;
}

export interface FinanceMonthViewRow {
  month: string;
  inflow: number;
  outflow: number;
  netAmount: number;
  runwayMonths: number;
  category?: string;
  department?: string;
}

export interface WorkspaceViewDataSnapshot {
  grants?: readonly GrantViewRow[];
  donations?: readonly DonationViewRow[];
  programs?: readonly ProgramViewRow[];
  financeMonths?: readonly FinanceMonthViewRow[];
  events?: readonly EventRsvpViewRow[];
}

export interface NormalizedBucket {
  id: string;
  recordLabel: string;
  groupLabel: string;
  sublabel: string;
  value: number;
  ratio: number;
  startPct: number;
  widthPct: number;
}

const res = (items: NormalizedBucket[], isCurrency = true, runwayMonths = 0, burnMonthly = 0) => ({
  items,
  isCurrency,
  runwayMonths,
  burnMonthly,
});

export function compactMoney(value: number): string {
  const abs = Math.abs(value);
  const s = value < 0 ? '-' : '';
  return abs >= 1_000_000
    ? `${s}$${(abs / 1_000_000).toFixed(1)}M`
    : abs >= 1_000
      ? `${s}$${Math.round(abs / 1_000)}k`
      : `${s}$${Math.round(abs)}`;
}

export const humanizeSlug = (slug: string): string =>
  (slug.trim() || 'general')
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');

function dateOffsetPct(iso: string | null | undefined, fb: number): number {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return fb;
  const pct = Math.round(((ms - Date.UTC(2026, 6, 1)) / (365 * 86_400_000)) * 100);
  return Math.max(4, Math.min(88, pct));
}

export function normalizeRows(
  descriptor: ViewRenderDescriptor,
  snapshot: Partial<WorkspaceViewDataSnapshot>,
): { items: NormalizedBucket[]; isCurrency: boolean; runwayMonths: number; burnMonthly: number } {
  const ds = descriptor.dataset;
  if (ds === 'event_rsvps') return res(normalizeEventRows(snapshot.events ?? []), false);
  if (ds === 'grants_portfolio' || ds === 'grant_obligations') {
    return res(
      (snapshot.grants ?? []).map((r, i) => {
        const startPct = dateOffsetPct(r.startAt, 8 + i * 14);
        const endPct = dateOffsetPct(r.deadlineAt, Math.min(94, startPct + 34));
        return {
          id: r.id,
          recordLabel: r.title,
          groupLabel: humanizeSlug(r.stage || r.status),
          sublabel: r.funderName,
          value: r.amount,
          ratio: r.stage === 'awarded' ? 92 : r.stage === 'submitted' ? 64 : 38,
          startPct,
          widthPct: Math.max(14, Math.min(96 - startPct, endPct - startPct)),
        };
      }),
    );
  }
  if (ds === 'donations_ledger' || ds === 'donor_stewardship') {
    return res(
      (snapshot.donations ?? []).map((r, i) => ({
        id: r.id,
        recordLabel: r.donorName,
        groupLabel: humanizeSlug(ds === 'donor_stewardship' ? r.tier : r.channel),
        sublabel: humanizeSlug(r.channel),
        value: r.amount,
        ratio: Math.min(100, Math.round((r.amount / 15000) * 100)),
        startPct: 10 + i * 18,
        widthPct: 28,
      })),
    );
  }
  if (
    ds === 'programs_enrollment' ||
    ds === 'pantry_inventory' ||
    ds === 'cases_caseload' ||
    ds === 'eligibility_verifications'
  ) {
    const pantry = ds === 'pantry_inventory';
    return res(
      (snapshot.programs ?? []).map((r, i) => {
        const pct = pantry
          ? Math.round((r.stockRatio ?? 0.5) * 100)
          : Math.round((r.enrolledCount / Math.max(1, r.capacityCount)) * 100);
        return {
          id: r.id,
          recordLabel: r.name,
          groupLabel: humanizeSlug(r.category ?? r.programKind),
          sublabel: `${r.enrolledCount}/${r.capacityCount}`,
          value: pantry ? pct : r.enrolledCount,
          ratio: Math.max(0, Math.min(100, pct)),
          startPct: 10 + i * 20,
          widthPct: 32,
        };
      }),
      false,
    );
  }
  const rows = snapshot.financeMonths ?? [];
  const last = rows[rows.length - 1];
  const isAudit = ds === 'audit_trail_receipts';
  return res(
    rows.map((r, i) => ({
      id: `fin-${i}-${r.month}`,
      recordLabel: r.month,
      groupLabel: humanizeSlug(r.department ?? r.category ?? r.month),
      sublabel: r.month,
      value:
        ds === 'payroll_and_accounts' || ds === 'proof_locked_disbursements'
          ? r.outflow
          : isAudit
            ? Math.max(1, Math.round(Math.abs(r.inflow) > 0 ? 1 : 0))
            : r.netAmount,
      ratio: Math.min(100, Math.round((r.inflow / Math.max(1, r.outflow)) * 65)),
      startPct: i * 20,
      widthPct: 22,
    })),
    !isAudit,
    last?.runwayMonths ?? 0,
    last?.outflow ?? 0,
  );
}

export function aggregateByGroup(items: readonly NormalizedBucket[]): NormalizedBucket[] {
  const map = new Map<string, NormalizedBucket>();
  for (const item of items) {
    const cur = map.get(item.groupLabel);
    if (cur) {
      cur.value += item.value;
      cur.ratio = Math.round((cur.ratio + item.ratio) / 2);
    } else {
      map.set(item.groupLabel, {
        ...item,
        id: `grp-${item.groupLabel.toLowerCase().replace(/\s+/g, '-')}`,
        recordLabel: item.groupLabel,
        sublabel: 'Aggregate group',
      });
    }
  }
  return [...map.values()];
}
