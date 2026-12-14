/**
 * Pure model mappers for the Tutoring Matches workspace blueprint (5 cards):
 * 1. Students waiting for a tutor (table, initials-only for minors, staged match action)
 * 2. Reading level growth (3 concentric rings without pace line)
 * 3. Tutor hours this month (area with gridlines and end dot; note: dated hours log is a known pack gap)
 * 4. Sessions this term (3x2 stacked bars with 20 slots and dotted future slots)
 * 5. Parent consent forms (dashed cannot-show card with looked-in footnote)
 */
import { viewerScopeAllows, type CardViewer } from '../../cardVisibility';
import type { EvaluatedViewModel } from '../../viewEvaluator';
import type { V8Cell, V8LegendItem } from '../../viewFaceModel';
import type { BlueprintCardSpec, WorkspaceBlueprint } from '../blueprintTypes';

export const WAITING_OVER_TWO_WEEKS_DAYS = 14;
export const WAITING_TABLE_MAX_ROWS = 6;
export const SESSIONS_TERM_SLOTS = 20;
export const SUGGEST_MATCH_ACTION_ID = 'suggest-match';

const MS_PER_DAY = 86_400_000;

export interface TutoringModelOptions {
  /** Injected reference clock for deterministic waiting-day calculations (never Date.now()). */
  readonly now?: Date;
  /** Viewer inspecting the workspace; enforces minors privacy via viewerScopeAllows. */
  readonly viewer?: CardViewer;
}

export interface WaitingStudentPopupRow {
  readonly id: string;
  readonly initials: string;
  readonly grade: string;
  readonly waitingDays: number;
  readonly fullName?: string;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Returns true only when the viewer has staff-and-up clearance to view minor full names in popups. */
export function canViewMinorFullNames(viewer?: CardViewer): boolean {
  if (!viewer) return false;
  return viewerScopeAllows('staff_and_up', viewer);
}

/** Computes whole UTC calendar days elapsed between an ISO YYYY-MM-DD date and an injected clock. */
export function computeWaitingDays(waitingSince: string, now: Date): number {
  const parts = waitingSince.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
  const [year, month, day] = parts as [number, number, number];
  const sinceUtc = Date.UTC(year, month - 1, day);
  const nowUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.floor((nowUtc - sinceUtc) / MS_PER_DAY));
}

export interface ResolvedWaitingRow {
  readonly id: string;
  readonly initials: string;
  readonly grade: string;
  readonly waitingDays: number;
  readonly overTwoWeeks: boolean;
  readonly actionLabel: string;
  readonly listIndex: number;
}

function parseWaitingRows(
  rawRows: readonly Record<string, unknown>[],
  now?: Date,
): readonly ResolvedWaitingRow[] {
  return rawRows.map((raw, index) => {
    const initials = str(raw.student) || str(raw.initials);
    const waitingSince = str(raw.waiting_since) || str(raw.waitingSince);
    const waitingDays =
      waitingSince && now ? computeWaitingDays(waitingSince, now) : num(raw.waitingDays, 0);
    const overTwoWeeks =
      waitingSince && now
        ? waitingDays > WAITING_OVER_TWO_WEEKS_DAYS
        : typeof raw.overTwoWeeks === 'boolean'
          ? raw.overTwoWeeks
          : waitingDays > WAITING_OVER_TWO_WEEKS_DAYS;
    return {
      id: str(raw.id) || `student-${index + 1}`,
      initials,
      grade: str(raw.grade),
      waitingDays,
      overTwoWeeks,
      actionLabel: str(raw.action) || 'Suggest a match',
      listIndex: index,
    };
  });
}

/**
 * Sorts waiting students longest-first by waitingDays while preserving original
 * list order on ties (for example the 3-way tie at 15 days).
 */
export function sortWaitingStudents(
  rows: readonly ResolvedWaitingRow[],
): readonly ResolvedWaitingRow[] {
  return [...rows].sort((a, b) => {
    if (b.waitingDays !== a.waitingDays) return b.waitingDays - a.waitingDays;
    return a.listIndex - b.listIndex;
  });
}

/**
 * Projects popup rows for the waiting list. Full names are included ONLY when
 * `viewerScopeAllows('staff_and_up', viewer)` is true, and omitted otherwise.
 */
export function projectStudentPopupRows(
  rawRows: readonly Record<string, unknown>[],
  options: TutoringModelOptions = {},
): readonly WaitingStudentPopupRow[] {
  const allowFullNames = canViewMinorFullNames(options.viewer);
  const resolved = sortWaitingStudents(parseWaitingRows(rawRows, options.now));
  return resolved.map((row) => {
    const source = rawRows[row.listIndex];
    const fullName = str(source?.full_name) || str(source?.fullName);
    return {
      id: row.id,
      initials: row.initials,
      grade: row.grade,
      waitingDays: row.waitingDays,
      ...(allowFullNames && fullName ? { fullName } : {}),
    };
  });
}

/** Builds a staged Phil prompt carrying only row id and initials, never a minor's full name. */
export function buildSuggestMatchPrompt(rowId: string, initials: string): string {
  return `Suggest a tutor match for student ${initials} (row ${rowId}). Review options before saving.`;
}

/** Dispatches the staged `open-phil` event for Suggest a match without writing any record. */
export function dispatchSuggestMatch(rowId: string, initials: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt: buildSuggestMatchPrompt(rowId, initials),
        modeKey: 'programs',
        submitImmediately: false,
      },
    }),
  );
}

/** Card 1: Students waiting for a tutor (initials-only table + staged match action for staff and up). */
export function mapWaitingStudentsCard(
  card: BlueprintCardSpec,
  options: TutoringModelOptions = {},
): EvaluatedViewModel {
  const canAct = canViewMinorFullNames(options.viewer);
  const sorted = sortWaitingStudents(parseWaitingRows(card.rows ?? [], options.now));
  const baseColumns = card.columns?.length ? [...card.columns] : ['Student', 'Grade', 'Waiting'];
  const columns = canAct ? [...baseColumns, 'Action'] : baseColumns;

  return {
    empty: false,
    headlineValue: card.headline ?? `${sorted.length} waiting`,
    headlineSub: card.sub ?? 'oldest first',
    headPill: {
      label: card.lockPill ?? 'Full names: program staff only',
      tone: 'quiet',
      icon: 'lock',
    },
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'table',
      columns,
      tpl: canAct ? '1.1fr 1fr 1fr auto' : '1.1fr 1fr 1fr',
      ...(canAct ? { hideHead: [baseColumns.length] } : {}),
      max: WAITING_TABLE_MAX_ROWS,
      more: card.footnote ?? undefined,
      rows: sorted.map((row) => {
        const waitingLabel = `${row.waitingDays} days`;
        const waitingCell: V8Cell = row.overTwoWeeks
          ? { kind: 'warn', text: waitingLabel }
          : waitingLabel;
        const cells: V8Cell[] = [row.initials, row.grade, waitingCell];
        if (canAct) {
          cells.push({
            kind: 'action',
            label: row.actionLabel,
            actionId: `${SUGGEST_MATCH_ACTION_ID}:${row.id}:${row.initials}`,
            ariaLabel: `Suggest a match for ${row.initials}`,
          });
        }
        return { id: row.id, cells };
      }),
    },
  };
}

/** Card 2: Reading level growth (3 concentric rings, no pace line). */
export function mapReadingGrowthCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rings = (card.rows ?? [])
    .filter((row) => typeof row.pct === 'number')
    .map((row) => ({
      label: str(row.label),
      pct: num(row.pct),
      valueLabel: String(num(row.count)),
    }));

  return {
    empty: false,
    headlineValue: card.headline ?? '61%',
    headlineSub: card.sub ?? '',
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'rings',
      rings,
    },
  };
}

/** Card 3: Tutor hours this month (smoothed area chart with gridlines and end dot). */
export function mapTutorHoursCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const points = (card.rows ?? [])
    .filter((row) => typeof row.hours === 'number')
    .map((row) => num(row.hours));

  return {
    empty: false,
    headlineValue: card.headline ?? `${points.reduce((a, b) => a + b, 0)} hrs`,
    headlineSub: card.sub ?? '',
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'area',
      points,
      axis: card.axis ?? [],
    },
  };
}

/** Card 4: Sessions this term (3x2 stacked bars with 20 term slots and dotted future slots). */
export function mapSessionsTermCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const rows = card.rows ?? [];
  const completedWeeks = rows.filter(
    (row) => row.ahead !== true && typeof row.held === 'number' && typeof row.missed === 'number',
  );
  const cols = completedWeeks.map((row) => [num(row.held), num(row.missed)] as const);
  const heldTotal = cols.reduce((sum, pair) => sum + pair[0], 0);
  const missedTotal = cols.reduce((sum, pair) => sum + pair[1], 0);

  const legend: V8LegendItem[] = (card.legend ?? []).map((entry) => {
    if (entry.series === 'future') {
      return { label: entry.label, swatch: 'future' };
    }
    const computedTotal = entry.series === 's3' ? missedTotal : heldTotal;
    return {
      label: entry.label,
      value: computedTotal.toLocaleString('en-US'),
      swatch: entry.series === 's3' ? 'k1' : 'k0',
    };
  });

  const ax = card.axis ?? rows.map((row) => str(row.week));

  return {
    empty: false,
    headlineValue: card.headline ?? `${(heldTotal + missedTotal).toLocaleString('en-US')} sessions`,
    headlineSub: card.sub ?? '',
    ...(card.pill ? { headPill: { label: card.pill, tone: 'warn' as const } } : {}),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'bars',
      bars: {
        cols,
        slots: Math.max(SESSIONS_TERM_SLOTS, cols.length),
        ax,
        channels: legend.filter((item) => item.swatch !== 'future').map((item) => item.label),
      },
      legend,
    },
  };
}

/** Card 5: Parent consent forms (dashed cannot-show card with two doors and looked-in footnote). */
export function mapParentConsentCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const message = card.sub ?? 'Nothing on record yet. Want a list to track consent?';
  const primaryLabel = card.actions?.[0] ?? 'Create a consent list';
  const secondaryLabel = card.actions?.[1];

  return {
    empty: true,
    headlineValue: card.headline ?? "Phil can't show this yet",
    headlineSub: message,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: { mark: 'table', columns: [], rows: [] },
    cannotShow: {
      message,
      primary: { label: primaryLabel, actionId: `primary:${card.key}` },
      ...(secondaryLabel
        ? { secondary: { label: secondaryLabel, actionId: `secondary:${card.key}` } }
        : {}),
      footnote: card.source.label,
    },
  };
}

/** Dispatches any Tutoring Matches blueprint card to its pure model mapper. */
export function mapTutoringCard(
  card: BlueprintCardSpec,
  _blueprint: WorkspaceBlueprint,
  options: TutoringModelOptions = {},
): EvaluatedViewModel {
  switch (card.key) {
    case 'waiting':
      return mapWaitingStudentsCard(card, options);
    case 'reading-growth':
      return mapReadingGrowthCard(card);
    case 'tutor-hours':
      return mapTutorHoursCard(card);
    case 'sessions':
      return mapSessionsTermCard(card);
    case 'consent':
      return mapParentConsentCard(card);
    default:
      return mapParentConsentCard(card);
  }
}
