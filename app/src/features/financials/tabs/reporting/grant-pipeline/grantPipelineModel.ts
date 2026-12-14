import { toDisplayStatus } from '@config/grantApplicationStatus';

/**
 * Grant pipeline status, the pure half (T404, grants half). Every grant
 * recorded in the workspace as of a date, sorted by deadline, counted and
 * totalled by status group, with the gaps a board would trip over named:
 * an open grant whose deadline has passed, an open grant with no deadline,
 * a grant with no requested amount. Nothing is fetched here.
 *
 * Status vocabulary: `nonprofit_grants.status` is enforced by the table's
 * CHECK constraint (researching, drafting, submitted, pending, awarded,
 * declined, reporting, processing, extracted, failed). The product reads
 * those words through `toDisplayStatus` in `@config/grantApplicationStatus`,
 * the one place that decides what "open" means for a grant, so this model
 * reads them the same way: `awarded` is won, `declined` (and what the helper
 * folds into it) is lost, everything else is the open pipeline. The helper is
 * silent on `reporting`, a post-award state in the CHECK, so it is read as
 * awarded here and labelled as such; that is the only word added.
 *
 * Real orgs keep their pipeline in `nonprofit_grant_applications` (FIN-4:
 * on 2026-09-24 every real org had 0 `nonprofit_grants` rows and 6 application
 * rows, statuses `saved` and `in_progress`). The report reads both tables;
 * `applicationToGrantRecord` maps an application row. Application words go
 * through the same `toDisplayStatus`: `saved` and `discovered` read as
 * Researching, `in_progress` as Drafting, all open.
 *
 * The report prints requested amounts only. `nonprofit_grants` has no awarded
 * amount, so the report prints what was requested for both and says so.
 */
export type PipelineGroup = 'open' | 'awarded' | 'closed';

export interface GrantRecord {
  id: string;
  title: string;
  funder: string;
  status: string | null;
  /** YYYY-MM-DD, or null when none is recorded. */
  deadline: string | null;
  /** Null when nothing, or nothing positive, was recorded. */
  amountRequested: number | null;
  programId: string | null;
  /** ISO instant of the record's last change, or null. */
  updatedAt: string | null;
}
export interface PipelineRow {
  id: string;
  grant: string;
  funder: string;
  program: string;
  status: string;
  group: PipelineGroup;
  deadline: string | null;
  /** Whole days from the as-of day; negative when overdue; null when undated. */
  daysToDeadline: number | null;
  amountRequested: number | null;
}
export interface StatusRow {
  label: string;
  group: PipelineGroup;
  grants: number;
  requested: number;
}
export interface GroupTotals {
  grants: number;
  requested: number;
}
export interface GrantPipeline {
  asOf: string;
  yearStart: string;
  rows: PipelineRow[];
  byStatus: StatusRow[];
  groups: Record<PipelineGroup, GroupTotals>;
  openCount: number;
  openRequested: number;
  awardedThisYear: number;
  closedThisYear: number;
  nextDeadline: string | null;
  daysToNextDeadline: number | null;
  overdueOpen: PipelineRow[];
  undatedOpen: PipelineRow[];
  noAmount: PipelineRow[];
  issues: string[];
}

const MS_PER_DAY = 86_400_000;
const GROUP_ORDER: Record<PipelineGroup, number> = { open: 0, awarded: 1, closed: 2 };

const toNumber = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;
export const day = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * One `nonprofit_grant_applications` row as the model reads it. The row has no
 * title, funder or deadline of its own; they live on the linked opportunity
 * (the `grant_opportunity` embed), and every real application in prod on
 * 2026-09-24 has none linked, so the placeholders are what a board will read.
 * An `amount_requested` of 0 is the prod value for "not entered" and reads as
 * no amount, as it does for grant rows.
 */
export function applicationToGrantRecord(row: Record<string, unknown>): GrantRecord {
  const opportunity = record(row.grant_opportunity);
  const funder = text(opportunity?.funder_name);
  return {
    id: String(row.id ?? ''),
    title: text(opportunity?.title) ?? funder ?? 'Untitled application',
    funder: funder ?? 'Funder not recorded',
    status: text(row.status),
    deadline: day(text(opportunity?.deadline)),
    amountRequested: toNumber(row.amount_requested),
    programId: text(row.program_id),
    updatedAt: text(row.updated_at),
  };
}

/** One `nonprofit_grants` row as the model reads it. */
export function toGrantRecord(row: Record<string, unknown>): GrantRecord {
  return {
    id: String(row.id ?? ''),
    title: text(row.title) ?? text(row.grant_name) ?? 'Untitled grant',
    funder: text(row.funder_name) ?? 'Funder not recorded',
    status: text(row.status),
    deadline: day(text(row.deadline)),
    amountRequested: toNumber(row.amount_requested),
    programId: text(row.program_id),
    updatedAt: text(row.updated_at),
  };
}

/** The status word as the board reads it, and which group it counts in. */
export function classifyStatus(status: string | null): { label: string; group: PipelineGroup } {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'reporting') return { label: 'Reporting', group: 'awarded' };
  const display = toDisplayStatus(raw);
  if (display.key === 'awarded') return { label: display.label, group: 'awarded' };
  if (display.key === 'declined') return { label: display.label, group: 'closed' };
  return { label: raw ? display.label : 'No status', group: 'open' };
}

const names = (rows: PipelineRow[]): string => rows.map((r) => r.grant).join(', ');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function buildGrantPipeline(input: {
  grants: readonly GrantRecord[];
  programNames?: Readonly<Record<string, string>>;
  asOf: string;
}): GrantPipeline {
  const { asOf } = input;
  const yearStart = `${asOf.slice(0, 4)}-01-01`;
  const rows: PipelineRow[] = input.grants
    .map((g): PipelineRow => {
      const { label, group } = classifyStatus(g.status);
      return {
        id: g.id,
        grant: g.title,
        funder: g.funder,
        program: (g.programId && input.programNames?.[g.programId]) || 'No program',
        status: label,
        group,
        deadline: g.deadline,
        daysToDeadline: g.deadline ? daysBetween(asOf, g.deadline) : null,
        amountRequested: g.amountRequested,
      };
    })
    .sort((a, b) => {
      if (a.deadline && b.deadline && a.deadline !== b.deadline)
        return a.deadline < b.deadline ? -1 : 1;
      if (Boolean(a.deadline) !== Boolean(b.deadline)) return a.deadline ? -1 : 1;
      return a.grant.localeCompare(b.grant);
    });

  const statusRows = new Map<string, StatusRow>();
  const groups: Record<PipelineGroup, GroupTotals> = {
    open: { grants: 0, requested: 0 },
    awarded: { grants: 0, requested: 0 },
    closed: { grants: 0, requested: 0 },
  };
  for (const row of rows) {
    const amount = row.amountRequested ?? 0;
    const status = statusRows.get(row.status) ?? {
      label: row.status,
      group: row.group,
      grants: 0,
      requested: 0,
    };
    status.grants += 1;
    status.requested += amount;
    statusRows.set(row.status, status);
    groups[row.group].grants += 1;
    groups[row.group].requested += amount;
  }
  const byStatus = [...statusRows.values()].sort(
    (a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group] || a.label.localeCompare(b.label),
  );

  const changedThisYear = new Set(
    input.grants
      .filter((g) => {
        const when = day(g.updatedAt);
        return when !== null && when >= yearStart && when <= asOf;
      })
      .map((g) => g.id),
  );
  const open = rows.filter((r) => r.group === 'open');
  const overdueOpen = open.filter((r) => r.deadline !== null && r.deadline < asOf);
  const undatedOpen = open.filter((r) => r.deadline === null);
  const noAmount = rows.filter((r) => r.amountRequested === null);
  const upcoming = open.find((r) => r.deadline !== null && r.deadline >= asOf) ?? null;

  const issues: string[] = [];
  if (overdueOpen.length)
    issues.push(
      `${plural(overdueOpen.length, 'open grant has', 'open grants have')} a deadline before ${asOf} and no decision recorded: ${names(overdueOpen)}. Record the outcome or the new deadline.`,
    );
  if (undatedOpen.length)
    issues.push(
      `${plural(undatedOpen.length, 'open grant carries', 'open grants carry')} no deadline and ${undatedOpen.length === 1 ? 'sorts' : 'sort'} last: ${names(undatedOpen)}.`,
    );
  if (noAmount.length)
    issues.push(
      `${plural(noAmount.length, 'grant carries', 'grants carry')} no requested amount; the totals exclude ${noAmount.length === 1 ? 'it' : 'them'}: ${names(noAmount)}.`,
    );
  if (!rows.length) issues.push('No grants are recorded in the workspace.');

  return {
    asOf,
    yearStart,
    rows,
    byStatus,
    groups,
    openCount: groups.open.grants,
    openRequested: groups.open.requested,
    awardedThisYear: rows.filter((r) => r.group === 'awarded' && changedThisYear.has(r.id)).length,
    closedThisYear: rows.filter((r) => r.group === 'closed' && changedThisYear.has(r.id)).length,
    nextDeadline: upcoming?.deadline ?? null,
    daysToNextDeadline: upcoming?.daysToDeadline ?? null,
    overdueOpen,
    undatedOpen,
    noAmount,
    issues,
  };
}
