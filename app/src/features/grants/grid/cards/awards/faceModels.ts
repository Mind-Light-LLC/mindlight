/**
 * What the Awards, Declines and Funder reports faces show, from the page's one read. Pure,
 * so each card draws exactly this and the tests pin it.
 *
 * Each face counts `applicationsInLens` on the view its pop-up opens, so the face and the
 * pop-up hold the same rows. A face reads only what the portfolio read holds; reporting
 * rules are read one award at a time, inside the pop-up (questions.md, Grants 4). What the
 * grant record does not hold (money spent, report dates, why a funder said no) stays
 * absent, and the face says so in one plain sentence (maps/grants.md, `awards`).
 */
import {
  emptyCardState,
  type CardEmptyCopy,
  type CardSizeClass,
  type CardState,
  type FigureModel,
  type RosterModel,
  type StencilView,
} from '@features/widgets';
import type { GrantsPageData } from '../../data/GrantsPageDataProvider';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
  type ApplicationsLensFilters,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import { DEFAULT_APPLICATION_FILTERS } from '../../../workspace-v2/portfolio/filterApplications';

/**
 * Dollars, compact as the pipeline writes amounts, the same on the figure and every row:
 * "$171K", "$12.5K", "$1.2M". USD, because the application row holds no currency.
 */
export const MONEY = {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
} as const;

const DOLLARS = new Intl.NumberFormat('en-US', MONEY);

/** The number on a face and the words after it, so only the number animates. */
export interface FaceFigure {
  value: number;
  unit: string;
  /** Dollars, written as `MONEY`. Else a count. */
  money: boolean;
}

/** Every face is loading, could not load (the frame offers retry), empty, or ready. */
type FaceModel<Ready> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ({ state: 'ready' } & Ready);

type Input = Pick<GrantsPageData, 'applications' | 'reads'>;

/**
 * What the pipeline labels Declined, the view the Declines pop-up opens. The label also
 * covers the statuses it maps there (a dismissed match among them), so the face counts
 * exactly the rows the pop-up lists.
 */
export const DECLINES_VIEW: Readonly<ApplicationsLensFilters> = {
  ...DEFAULT_APPLICATION_FILTERS,
  deadlineFilter: 'all',
  statusFilter: 'declined',
};

/** A face's state as the card frame draws it. */
export function cardStateOf(
  face: FaceModel<object>,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') return emptyCardState(empty, face.sentence);
  return { status: 'ready' };
}

function notReady(input: Input): FaceModel<never> | null {
  const read = input.reads.applications;
  if (read.state === 'loading') return { state: 'loading' };
  if (read.state === 'failed') {
    return { state: 'failed', sentence: 'Could not load your applications.' };
  }
  return null;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

const DAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** The decision date as a time, or null when the record holds none. */
function decidedAt(row: EnrichedApplicationRow): number | null {
  const value = row.decision_date;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

/** "Oct 2, 2026": the calendar day the record holds, read in UTC as deadlines are. */
function decisionDay(row: EnrichedApplicationRow): string | null {
  const time = decidedAt(row);
  return time === null ? null : DAY.format(new Date(time));
}

/** The amount awarded, when the record holds a positive one. */
function amountAwarded(row: EnrichedApplicationRow): number | null {
  const raw: unknown = row.amount_awarded;
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Newest decision first, then the undated, each tie settled by title. */
function newestFirst(rows: EnrichedApplicationRow[]): EnrichedApplicationRow[] {
  return [...rows].sort((a, b) => {
    const at = decidedAt(a);
    const bt = decidedAt(b);
    if (at !== bt) {
      if (at === null) return 1;
      if (bt === null) return -1;
      return bt - at;
    }
    return applicationTitle(a).localeCompare(applicationTitle(b));
  });
}

// ── Awards and obligations ──────────────────────────────────────────────────

/** An award as the face names it. */
export interface AwardRow {
  applicationId: string;
  title: string;
  /** The funder, then the decision date when one is on record. */
  meta: string;
  /** The amount awarded, written as `MONEY`, or "No amount". */
  amount: string;
  amountMissing: boolean;
}

export interface AwardsReady {
  /** Money awarded across the awards with an amount on record, else how many awards. */
  figure: FaceFigure;
  line: string;
  /** Newest decision first. None at 1x1, where the line says how many there are. */
  rows: AwardRow[];
  /** Tall and large: how many awards the list leaves out. The card opens them all. */
  more: string | null;
  /** What the grant record does not hold, said at every size. */
  note: string;
}

/** How many awards each size names. */
const AWARD_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 2, tall: 3, large: 4 };

const AWARDS_NOT_HELD = 'Money spent and report dates are not on the grant record.';

function toAwardRow(row: EnrichedApplicationRow): AwardRow {
  const day = decisionDay(row);
  const funder = applicationFunder(row);
  const amount = amountAwarded(row);
  return {
    applicationId: row.id,
    title: applicationTitle(row),
    meta: day ? `${funder} · ${day}` : funder,
    amount: amount === null ? 'No amount' : DOLLARS.format(amount),
    amountMissing: amount === null,
  };
}

/** The total counts only amounts on record, and the line says how many have none. */
function awardsHeadline(awards: EnrichedApplicationRow[]): Pick<AwardsReady, 'figure' | 'line'> {
  const count = awards.length;
  const amounts = awards.flatMap((row) => {
    const amount = amountAwarded(row);
    return amount === null ? [] : [amount];
  });
  if (amounts.length === 0) {
    return {
      figure: { value: count, unit: plural(count, 'award', 'awards'), money: false },
      line: plural(count, 'It has no amount on record.', 'None has an amount on record.'),
    };
  }
  const missing = count - amounts.length;
  const across = count === 1 ? 'From 1 award' : `Across ${count} awards`;
  const gap = `${missing} ${plural(missing, 'has', 'have')} no amount on record`;
  return {
    figure: {
      value: amounts.reduce((sum, amount) => sum + amount, 0),
      unit: 'awarded',
      money: true,
    },
    line: missing === 0 ? `${across}.` : `${across}; ${gap}.`,
  };
}

/** The Awards face: money awarded, then more of the awards as the card grows. */
export function awardsFace(
  input: Input,
  size: CardSizeClass,
  now: Date = new Date(),
): FaceModel<AwardsReady> {
  const waiting = notReady(input);
  if (waiting) return waiting;
  const awards = applicationsInLens(input.applications, APPLICATIONS_LENS_VIEWS.awards, now);
  if (awards.length === 0) return { state: 'empty', sentence: 'No awards on record yet.' };
  const rows = newestFirst(awards).slice(0, AWARD_ROWS[size]).map(toAwardRow);
  const left = awards.length - rows.length;
  const listed = size === 'tall' || size === 'large';
  return {
    state: 'ready',
    ...awardsHeadline(awards),
    rows,
    more:
      listed && left > 0
        ? `${left} more ${plural(left, 'award', 'awards')} in the full list.`
        : null,
    note: AWARDS_NOT_HELD,
  };
}

// ── Declines and Funder reports: one fact each, fixed at 1x1 ────────────────

export interface FactReady {
  figure: FaceFigure;
  line: string;
  /** What the record does not hold, or the one door, in one plain sentence. */
  note: string;
}

/** The Declines face: how many, and the most recent decision on record. */
export function declinesFace(input: Input, now: Date = new Date()): FaceModel<FactReady> {
  const waiting = notReady(input);
  if (waiting) return waiting;
  const declined = applicationsInLens(input.applications, DECLINES_VIEW, now);
  const count = declined.length;
  if (count === 0) return { state: 'empty', sentence: 'No declines on record.' };
  const latest = newestFirst(declined)[0];
  const day = decisionDay(latest);
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'decline', 'declines'), money: false },
    line: day
      ? `Most recent: ${applicationTitle(latest)}, ${day}.`
      : plural(count, 'It has no decision date on record.', 'None has a decision date on record.'),
    note: 'Reasons are not on record.',
  };
}

/**
 * The Funder reports face. Most post-award report dates are kept as the funder's rule
 * text, read one award at a time, so it counts the awards that owe reports rather than
 * reports due (maps/grants.md, `awards`, not held).
 */
export function reportsFace(input: Input, now: Date = new Date()): FaceModel<FactReady> {
  const waiting = notReady(input);
  if (waiting) return waiting;
  const count = applicationsInLens(input.applications, APPLICATIONS_LENS_VIEWS.awards, now).length;
  if (count === 0) {
    return {
      state: 'empty',
      sentence: 'No awards on record yet. Funder reports start with an award.',
    };
  }
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'award', 'awards'), money: false },
    line: 'Report dates are kept in the funder’s own words.',
    note: plural(count, 'Open it to read its rules.', 'Open one to read its rules.'),
  };
}

const EMPTY_AWARDS_ROSTER: RosterModel = {
  total: 0,
  unit: 'awards',
  members: [],
  byStatus: [],
  zeroLine: 'No awards on record yet.',
};

/** Stencil roster model for Awards and obligations (redacts members at summary). */
export function awardsModel(input: Input, view: StencilView, now: Date = new Date()): RosterModel {
  if (notReady(input)) return EMPTY_AWARDS_ROSTER;
  const awards = applicationsInLens(input.applications, APPLICATIONS_LENS_VIEWS.awards, now);
  if (awards.length === 0) return EMPTY_AWARDS_ROSTER;
  const amounts = awards.flatMap((row) => {
    const amount = amountAwarded(row);
    return amount === null ? [] : [amount];
  });
  const totalAmount = amounts.reduce((sum, amount) => sum + amount, 0);
  const missing = awards.length - amounts.length;
  const baseUnit = plural(awards.length, 'award', 'awards');
  const unit =
    amounts.length > 0 ? `${baseUnit} · ${DOLLARS.format(totalAmount)} awarded` : baseUnit;
  const byStatus: RosterModel['byStatus'][number][] = [];
  if (amounts.length > 0) {
    byStatus.push({ label: 'Amount recorded', tone: 'ok', count: amounts.length });
  }
  if (missing > 0) {
    byStatus.push({ label: 'No amount', tone: 'quiet', count: missing });
  }

  if (view.visibility === 'summary') {
    return {
      total: awards.length,
      unit,
      members: [],
      byStatus,
      zeroLine: 'No awards on record yet.',
    };
  }

  const members: RosterModel['members'][number][] = newestFirst(awards).map((row) => {
    const funder = applicationFunder(row);
    const title = applicationTitle(row);
    const day = decisionDay(row);
    const amount = amountAwarded(row);
    const detailParts = title !== funder ? [title, day] : [day ?? 'Award on record'];
    return {
      id: row.id,
      title: funder,
      kind: 'organization',
      detail: detailParts.filter(Boolean).join(' · '),
      status:
        amount === null
          ? { label: 'No amount', tone: 'quiet' }
          : { label: DOLLARS.format(amount), tone: 'ok' },
    };
  });

  return {
    total: awards.length,
    unit,
    members,
    byStatus,
    zeroLine: 'No awards on record yet.',
    action: { label: 'Open awards' },
  };
}

/** Stencil figure model for Declines (short chip, redacts application title at summary). */
export function declinesModel(
  input: Input,
  view: StencilView,
  now: Date = new Date(),
): FigureModel {
  const face = declinesFace(input, now);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'declines', zero: true },
      line: 'No declines on record.',
    };
  }
  const count = face.figure.value;
  const line =
    view.visibility === 'summary'
      ? `${countText(count)} ${plural(count, 'decline', 'declines')} on record.`
      : face.line;
  return {
    value: { display: countText(count), unit: face.figure.unit },
    status: { label: 'No reason logged', tone: 'quiet' },
    line,
  };
}

/** Stencil figure model for Funder reports. */
export function reportsModel(input: Input, now: Date = new Date()): FigureModel {
  const face = reportsFace(input, now);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'awards', zero: true },
      line: 'No awards on record yet.',
    };
  }
  return {
    value: { display: countText(face.figure.value), unit: face.figure.unit },
    status: { label: 'Rules per award', tone: 'quiet' },
    line: face.line,
  };
}
