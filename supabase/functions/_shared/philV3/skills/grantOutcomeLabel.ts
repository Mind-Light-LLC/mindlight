// Pair a drafted application with what the funder decided.
//
// `nonprofit_grant_applications` already holds BOTH halves on one row:
//   - the text:    question_answers, cited_evidence, phil_drafted_at  (grantDraftPort.writeDraft)
//   - the outcome: decision_date, amount_awarded, status              (grantOutcomePort)
// Both ports key the same row (nonprofit_id, grant_opportunity_id), so "this text
// won" is a single-row read, not a join. Nothing has ever performed it. This is
// the cleanest (text, label) pair in the schema.
//
// ── Two traps this module exists to encode ──────────────────────────────────
//
// 1. WON IS NOT READABLE FROM `status`. A funded outcome deliberately leaves
//    status at 'submitted' so `on_grant_status_change` can never fire; the
//    grantOutcome skill makes 'awarded' type-unrepresentable on purpose. Only
//    DECLINED writes a status. So a naive `status = 'awarded'` miner finds zero
//    wins forever and concludes Phil never wins anything. The signal is
//    asymmetric and you must read amount_awarded to see a win.
//
// 2. ONLY PHIL-DRAFTED TEXT SAYS ANYTHING ABOUT PHIL. `phil_drafted_at` marks
//    the text Phil wrote. If a human rewrote the answers before submission, the
//    funder judged THEIR prose. Crediting Phil for that win (or blaming it for
//    that loss) would teach the wrong lesson from real money. The pair carries
//    the distinction rather than flattening it.
//
// Pure. No I/O, no clock, no model.

/** What the funder decided about a submitted application. */
export type GrantOutcomeLabel =
  /** Funded: a decision was recorded with an award amount. */
  | 'won'
  /** Declined: the org recorded the rejection. */
  | 'lost'
  /** No decision recorded yet. Not a loss. */
  | 'undecided'
  /** Decided, but the row cannot say which way. Never guessed. */
  | 'indeterminate';

/** The row columns this reads. Everything is untrusted at the DB boundary. */
export interface GrantApplicationOutcomeRowish {
  id?: unknown;
  status?: unknown;
  decision_date?: unknown;
  amount_awarded?: unknown;
  question_answers?: unknown;
  phil_drafted_at?: unknown;
}

export interface OutcomeVerdict {
  label: GrantOutcomeLabel;
  /** Why this label, in words, so a reader never has to re-derive the asymmetry. */
  reason: string;
  amountAwarded: number | null;
  decisionDate: string | null;
}

export const DECLINED_STATUS = 'declined';
export const SUBMITTED_STATUS = 'submitted';

function str(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Derive what the funder decided, from the row as the outcome skill writes it.
 *
 * Reads amount_awarded rather than status to find a win, because a funded
 * outcome never writes a status. See trap 1 above.
 */
export function deriveOutcomeLabel(row: GrantApplicationOutcomeRowish): OutcomeVerdict {
  const status = str(row.status);
  const decisionDate = str(row.decision_date);
  const amountAwarded = num(row.amount_awarded);

  if (status === DECLINED_STATUS) {
    return {
      label: 'lost',
      reason:
        'The application was declined: the outcome skill writes status=declined on rejection.',
      amountAwarded: null,
      decisionDate,
    };
  }

  if (decisionDate === null) {
    return {
      label: 'undecided',
      reason:
        'No decision_date is recorded, so the funder has not decided (or the org has not told ' +
        'us). This is not a loss.',
      amountAwarded,
      decisionDate: null,
    };
  }

  if (amountAwarded !== null && amountAwarded > 0) {
    return {
      label: 'won',
      reason:
        `A decision was recorded on ${decisionDate} with an award of ${amountAwarded}. Note the ` +
        'status stays "submitted" on a win by design, so a status-based read would miss this.',
      amountAwarded,
      decisionDate,
    };
  }

  return {
    label: 'indeterminate',
    reason:
      `A decision was recorded on ${decisionDate}, but the row carries no award amount and no ` +
      'declined status. It cannot say whether this was funded at zero or simply left incomplete, ' +
      'so it is not counted either way.',
    amountAwarded,
    decisionDate,
  };
}

/** One answered section of a draft, paired with its outcome by the row it lives on. */
export interface DraftedSection {
  questionId: string;
  text: string;
  wordCount: number | null;
}

export interface LabeledDraft {
  applicationId: string;
  verdict: OutcomeVerdict;
  /**
   * True when `phil_drafted_at` is set: the text below is Phil's. When false the
   * outcome judges a human's prose and says nothing about Phil. See trap 2.
   */
  philDrafted: boolean;
  sections: DraftedSection[];
}

/** Read `question_answers` into sections. Malformed entries are skipped, never invented. */
export function readSections(questionAnswers: unknown): DraftedSection[] {
  if (!questionAnswers || typeof questionAnswers !== 'object' || Array.isArray(questionAnswers)) {
    return [];
  }
  const out: DraftedSection[] = [];
  for (const [questionId, value] of Object.entries(questionAnswers as Record<string, unknown>)) {
    if (typeof value === 'string') {
      if (value.trim().length > 0) out.push({ questionId, text: value, wordCount: null });
      continue;
    }
    if (!value || typeof value !== 'object') continue;
    const answer = value as { answer?: unknown; text?: unknown; word_count?: unknown };
    const text = str(answer.answer) ?? str(answer.text);
    if (!text) continue;
    out.push({ questionId, text, wordCount: num(answer.word_count) });
  }
  return out;
}

/**
 * Pair one application row's text with its outcome. Returns null when the row
 * carries no drafted text: there is nothing to learn from an empty application.
 */
export function pairDraftWithOutcome(row: GrantApplicationOutcomeRowish): LabeledDraft | null {
  const sections = readSections(row.question_answers);
  if (sections.length === 0) return null;
  return {
    applicationId: str(row.id) ?? '',
    verdict: deriveOutcomeLabel(row),
    philDrafted: str(row.phil_drafted_at) !== null,
    sections,
  };
}

export interface OutcomeCohort {
  total: number;
  won: number;
  lost: number;
  undecided: number;
  indeterminate: number;
  /** Decided AND written by Phil: the only rows that say anything about Phil. */
  teachable: number;
}

/**
 * The smallest decided, Phil-drafted cohort worth a rate. Chosen to be obviously
 * insufficient rather than precisely right: the point is to refuse early, not to
 * be clever about where the line sits.
 *
 * For scale, production on 2026-07-16 held FOUR applications, of which:
 *   - 0 carried any answer text at all (question_answers empty on every row)
 *   - 0 had phil_drafted_at set: Phil has never drafted an application in prod
 *   - 0 were decided; the only statuses present were 'in_progress' and 'saved'
 * So this pair currently has zero rows on BOTH halves. That is not a reason to
 * skip building it: the labeler is what stops the first real cohort from being
 * read wrong (see the two traps at the top). It IS a reason never to quote a
 * rate.
 */
export const MIN_TEACHABLE_COHORT = 30;

export function summarizeOutcomes(drafts: readonly LabeledDraft[]): OutcomeCohort {
  const count = (label: GrantOutcomeLabel) =>
    drafts.filter((d) => d.verdict.label === label).length;
  return {
    total: drafts.length,
    won: count('won'),
    lost: count('lost'),
    undecided: count('undecided'),
    indeterminate: count('indeterminate'),
    teachable: drafts.filter(
      (d) => d.philDrafted && (d.verdict.label === 'won' || d.verdict.label === 'lost'),
    ).length,
  };
}

/**
 * May we state a win rate? Almost certainly not, and this returns the reason.
 *
 * A win rate over four applications from one organization is not a measurement,
 * it is a number with a percent sign. Publishing it would invite exactly the
 * mistake this codebase has already made once: a figure gets quoted, outlives
 * its context, and becomes a fact nobody can trace. So the refusal is a typed
 * return value rather than a convention someone can forget.
 */
export function winRateReportability(
  cohort: OutcomeCohort,
): { reportable: false; reason: string } | { reportable: true; rate: number } {
  if (cohort.teachable < MIN_TEACHABLE_COHORT) {
    return {
      reportable: false,
      reason:
        `Only ${cohort.teachable} decided, Phil-drafted applications exist (${MIN_TEACHABLE_COHORT} ` +
        'is the floor). A win rate from this would be a number with a percent sign, not a ' +
        'measurement. Report the pairs, not a rate.',
    };
  }
  return { reportable: true, rate: cohort.won / (cohort.won + cohort.lost) };
}
