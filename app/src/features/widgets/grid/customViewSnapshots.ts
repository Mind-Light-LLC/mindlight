/**
 * Loads live organization workspace records through `@api` barrels and normalizes
 * them into `WorkspaceViewDataSnapshot` shapes for custom view card rendering.
 */
import { financialsApi } from '@api/domains/financials';
import { grantsApi } from '@api/domains/grants';
import { programsApi } from '@api/domains/programs';
import { loadEventRsvpRows } from './viewEventsDataset';
import type {
  DonationViewRow,
  FinanceMonthViewRow,
  GrantViewRow,
  ProgramViewRow,
  ViewDatasetKind,
  WorkspaceViewDataSnapshot,
} from './viewNormalize';

type UnknownRow = Readonly<Record<string, unknown>>;

function str(row: UnknownRow, keys: readonly string[], fallback = ''): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return fallback;
}

function num(row: UnknownRow, keys: readonly string[], fallback = 0): number {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim()) {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

function asRows(value: unknown): UnknownRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is UnknownRow => Boolean(item) && typeof item === 'object');
}

function mapGrantRows(raw: unknown): GrantViewRow[] {
  return asRows(raw).map((row, idx) => ({
    id: str(row, ['id'], `grant-${idx}`),
    title: str(row, ['title', 'grant_title', 'grant_name', 'name'], 'Untitled grant'),
    funderName: str(row, ['funder_name', 'funderName', 'funder'], 'Funder'),
    stage: str(row, ['stage', 'status'], 'prospect'),
    status: str(row, ['status', 'stage'], 'active'),
    amount: num(row, ['amount_requested', 'award_amount', 'amount'], 0),
    startAt: str(row, ['start_date', 'submitted_at', 'created_at']) || null,
    deadlineAt: str(row, ['deadline', 'due_date', 'report_due_date']) || null,
  }));
}

function mapDonationRows(raw: unknown): DonationViewRow[] {
  return asRows(raw).map((row, idx) => {
    const amount = num(row, ['amount', 'net_amount'], 0);
    const defaultTier = amount >= 5000 ? 'leadership' : amount >= 1000 ? 'major' : 'annual';
    return {
      id: str(row, ['id'], `donation-${idx}`),
      donorName: str(row, ['donor_name', 'donorName', 'supporter_name'], 'Donor'),
      amount,
      channel: str(row, ['payment_method', 'channel', 'source'], 'direct'),
      tier: str(row, ['tier', 'donor_tier'], defaultTier),
      giftAt: str(row, ['donated_at', 'created_at']) || null,
    };
  });
}

function mapProgramRows(raw: unknown): ProgramViewRow[] {
  const list =
    raw && typeof raw === 'object' && 'programs' in raw
      ? (raw as { programs?: unknown }).programs
      : raw;
  return asRows(list).map((row, idx) => ({
    id: str(row, ['id'], `program-${idx}`),
    name: str(row, ['name', 'title'], 'Program'),
    programKind: str(row, ['program_kind', 'category', 'kind'], 'community'),
    category: str(row, ['category', 'program_kind']) || undefined,
    enrolledCount: num(
      row,
      ['enrolled_count', 'beneficiaries_served', 'participants_served', 'active_count'],
      0,
    ),
    capacityCount: Math.max(1, num(row, ['capacity', 'target_participants', 'capacity_count'], 25)),
    ...(row.stock_ratio !== undefined ? { stockRatio: num(row, ['stock_ratio'], 0.5) } : {}),
  }));
}

type MonthBucket = { inflow: number; outflow: number; category?: string; department?: string };

function mapFinanceMonthRows(txRaw: unknown, fundsRaw: unknown): FinanceMonthViewRow[] {
  const totalCash = asRows(fundsRaw).reduce(
    (sum, f) => sum + num(f, ['balance', 'current_balance'], 0),
    0,
  );
  const byMonth = new Map<string, MonthBucket>();

  for (const row of asRows(txRaw)) {
    const month = str(row, ['transaction_date', 'created_at']).slice(0, 7) || 'Current';
    const rawAmount = num(row, ['amount'], 0);
    const kind = str(row, ['type', 'transaction_type']).toLowerCase();
    const bucket = byMonth.get(month) ?? { inflow: 0, outflow: 0 };
    if (kind === 'expense' || kind === 'outflow' || rawAmount < 0)
      bucket.outflow += Math.abs(rawAmount);
    else bucket.inflow += Math.abs(rawAmount);
    bucket.category ||= str(row, ['category']) || undefined;
    bucket.department ||= str(row, ['program_area', 'department']) || undefined;
    byMonth.set(month, bucket);
  }

  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, b]) => ({
      month,
      inflow: b.inflow,
      outflow: b.outflow,
      netAmount: b.inflow - b.outflow,
      runwayMonths: b.outflow > 0 ? Math.max(0, totalCash / b.outflow) : 0,
      ...(b.category ? { category: b.category } : {}),
      ...(b.department ? { department: b.department } : {}),
    }));
}

/**
 * Fetches workspace records needed by `dataset` for `nonprofitId`.
 * Returns an empty partial snapshot when `nonprofitId` is missing or a read fails.
 */
export async function loadCustomViewSnapshot(
  nonprofitId: string | null | undefined,
  dataset: ViewDatasetKind,
): Promise<Partial<WorkspaceViewDataSnapshot>> {
  const id = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!id) return {};

  try {
    if (dataset === 'event_rsvps') return { events: await loadEventRsvpRows(id) };
    if (dataset === 'grants_portfolio' || dataset === 'grant_obligations') {
      const res = await grantsApi.list(id);
      return { grants: mapGrantRows(res?.data) };
    }
    if (dataset === 'donations_ledger' || dataset === 'donor_stewardship') {
      const res =
        typeof financialsApi.listAllDonations === 'function'
          ? await financialsApi.listAllDonations(id)
          : await financialsApi.listDonations(id);
      return { donations: mapDonationRows(res?.data) };
    }
    if (
      dataset === 'programs_enrollment' ||
      dataset === 'pantry_inventory' ||
      dataset === 'cases_caseload' ||
      dataset === 'eligibility_verifications'
    ) {
      const res = await programsApi.list(id);
      return { programs: mapProgramRows(res?.data) };
    }
    const [txRes, fundRes] = await Promise.all([
      financialsApi.listTransactions(id),
      financialsApi.listFunds(id),
    ]);
    return { financeMonths: mapFinanceMonthRows(txRes?.data, fundRes?.data) };
  } catch {
    return {};
  }
}
