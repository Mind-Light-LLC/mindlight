import { answerProgress, toDisplayStatus } from './statusModel';

/**
 * The Grant Trail: five familiar stages every grant walks, per
 * docs/product/design-stencils/grants-trail.md. Trail dots and the one
 * next-move button both derive from this same pure stage index, computed
 * from data already on the application record (status, Phil draft and
 * approval timestamps, submission date). No new state, no new columns.
 */
export const TRAIL_STAGE_LABELS = [
  'Requirements',
  'Write',
  'Green light',
  'Submit & Export',
  'Hear back',
] as const;

export type TrailStageIndex = 0 | 1 | 2 | 3 | 4;

/** The subset of an application row the trail stage derivation reads. */
export interface TrailStageInput {
  status: string | null | undefined;
  phil_drafted_at?: string | null;
  approved_at?: string | null;
  submitted_date?: string | null;
}

function hasValue(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Pure derivation of which of the five trail stages an application is on.
 * Ordered most-authoritative-signal-first so a later, more concrete fact
 * (submitted, approved, drafted) always wins over an earlier or stale status
 * string.
 */
export function trailStageIndex(application: TrailStageInput): TrailStageIndex {
  const display = toDisplayStatus(application.status);

  if (display.terminal) return 4; // awarded or declined: the result is in
  if (display.key === 'submitted' || hasValue(application.submitted_date)) return 4;
  if (hasValue(application.approved_at)) return 3;
  if (display.key === 'in_review' || hasValue(application.phil_drafted_at)) return 2;
  if (display.key === 'drafting') return 1;
  return 0; // researching, or a status we don't yet recognize
}

/** The subset of an application row the next-move derivation reads. */
export interface NextMoveInput extends TrailStageInput {
  question_answers?: unknown;
  writing_progress?: unknown;
}

/**
 * One next-move verb per application, exactly as the stencil asks: a
 * director-legible sentence, never a status word. Pure function of the
 * application plus the (already-resolved) assignee display name; the button
 * itself just opens the application, the verb tells the director what for.
 */
export function nextMoveForApplication(
  application: NextMoveInput,
  assigneeName?: string | null,
  options?: { windowClosed?: boolean },
): string {
  const stage = trailStageIndex(application);

  // Telling a director to check requirements on a window that already closed
  // sends them to work they cannot win. Most funders run an annual cycle, so
  // the honest move is to go find the next one.
  if (options?.windowClosed && stage < 4) return 'Look for the next cycle';

  switch (stage) {
    case 0:
      return 'Check requirements';
    case 1: {
      const progress = answerProgress(application.question_answers, application.writing_progress);
      if (progress.total === 0) return 'Start writing';
      const remaining = Math.max(progress.total - progress.answered, 0);
      if (remaining === 0) return 'Send for a green light';
      return `Answer ${remaining} question${remaining === 1 ? '' : 's'}`;
    }
    case 2:
      return assigneeName ? `Nudge ${assigneeName}` : 'Ask for a green light';
    case 3:
      return 'Submit it';
    case 4: {
      const display = toDisplayStatus(application.status);
      if (display.key === 'awarded') return 'See what you won';
      if (display.key === 'declined') return 'See what happened';
      return 'Wait to hear back';
    }
    default:
      return 'Open this grant';
  }
}
