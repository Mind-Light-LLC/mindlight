/**
 * Status model for the Portfolio: the display labels, plus pure
 * deadline-countdown and answer-progress helpers.
 *
 * The status vocabulary itself MOVED to `@config/grantApplicationStatus` on
 * 2026-08-26 and is re-exported here, so every caller in this feature is
 * untouched. It moved because Home was counting open grants with its own
 * private rule (`status === 'saved'`) and printing a different number than this
 * workspace did off the same rows. A vocabulary two features need is not a
 * detail of one of them.
 *
 * Grounding for the values themselves now lives in that module.
 */
export { toDisplayStatus, isOpenStatus, isDraftingStatus } from '@config/grantApplicationStatus';
export type { DisplayStatus, DisplayStatusKey } from '@config/grantApplicationStatus';

// ── Deadline countdown ───────────────────────────────────────────────────────

export interface DeadlineCountdown {
  /** True when there is no parseable deadline. */
  none: boolean;
  /** Whole days until the deadline; negative when overdue. Null when none. */
  days: number | null;
  /** True when the deadline is in the past. */
  overdue: boolean;
  /** Short label, e.g. "No deadline", "Due today", "3 days left", "2 days overdue". */
  label: string;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Pure deadline countdown. `deadline` is an ISO date or timestamp (e.g.
 * `reminder_date`). `now` is injectable for deterministic tests. Whole-day
 * granularity, computed from the day boundaries so "today" is stable.
 */
export function deadlineCountdown(
  deadline: string | null | undefined,
  now: Date = new Date(),
): DeadlineCountdown {
  if (typeof deadline !== 'string' || deadline.trim() === '') {
    return { none: true, days: null, overdue: false, label: 'No deadline' };
  }
  const due = new Date(deadline);
  if (Number.isNaN(due.getTime())) {
    return { none: true, days: null, overdue: false, label: 'No deadline' };
  }
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const nowDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((dueDay - nowDay) / MS_PER_DAY);
  if (days === 0) return { none: false, days: 0, overdue: false, label: 'Due today' };
  if (days < 0) {
    const n = Math.abs(days);
    return { none: false, days, overdue: true, label: `${n} day${n === 1 ? '' : 's'} overdue` };
  }
  return { none: false, days, overdue: false, label: `${days} day${days === 1 ? '' : 's'} left` };
}

// ── Answer progress ──────────────────────────────────────────────────────────

export interface AnswerProgress {
  answered: number;
  total: number;
  /** 0..100 integer. 0 when there are no questions. */
  percent: number;
}

function nonEmptyAnswer(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;
  if (value && typeof value === 'object') {
    const content = (value as { content?: unknown }).content;
    return typeof content === 'string' && content.trim().length > 0;
  }
  return false;
}

/**
 * Answer progress from the `question_answers` JSON map (and, when present, the
 * `writing_progress` rollup). Tolerates null, non-object, and malformed values.
 * `question_answers` values are `{ content, word_count, ai_assisted, last_saved }`
 * per the column comment; an answer counts when it carries non-empty content.
 */
export function answerProgress(
  questionAnswers: unknown,
  writingProgress?: unknown,
): AnswerProgress {
  const rollup = readWritingProgress(writingProgress);
  if (rollup) return rollup;

  if (!questionAnswers || typeof questionAnswers !== 'object') {
    return { answered: 0, total: 0, percent: 0 };
  }
  const entries = Object.values(questionAnswers as Record<string, unknown>);
  const total = entries.length;
  if (total === 0) return { answered: 0, total: 0, percent: 0 };
  const answered = entries.filter(nonEmptyAnswer).length;
  return { answered, total, percent: Math.round((answered / total) * 100) };
}

/** Read a `{ questions_answered, total_questions, percent_complete }` rollup if valid. */
function readWritingProgress(writingProgress: unknown): AnswerProgress | null {
  if (!writingProgress || typeof writingProgress !== 'object') return null;
  const wp = writingProgress as Record<string, unknown>;
  const total = numeric(wp.total_questions);
  const answered = numeric(wp.questions_answered);
  if (total === null || total <= 0 || answered === null) return null;
  const percentRaw = numeric(wp.percent_complete);
  const percent =
    percentRaw !== null
      ? clampPercent(percentRaw)
      : Math.round((Math.min(answered, total) / total) * 100);
  return { answered: Math.min(answered, total), total, percent };
}

function numeric(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

// ── Amount formatting (compact, for the stat strip and cards) ─────────────────

/** Placeholder shown when an amount is absent (ASCII hyphen, never an em dash). */
export const NO_AMOUNT = '-';

/**
 * Compact USD-style amount for the portfolio tiles (e.g. "$1.2M", "$50K", "-").
 * Pure; tolerates null and non-finite values. Locale defaults to en-US. We use
 * USD as the portfolio rollup currency because the applications table stores a
 * bare `amount_requested` numeric with no per-row currency column.
 */
export function formatCompactAmount(value: number | null | undefined, locale = 'en-US'): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return NO_AMOUNT;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

// The portfolio rollup and deadline semantics live in ./deadlineModel.
