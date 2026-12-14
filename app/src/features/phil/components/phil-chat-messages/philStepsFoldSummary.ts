/**
 * Pure copy for the Phil 3.5 step rows and the folded turn.
 *
 * A row's trailing detail is the surface chip text and the measured duration
 * ("Donors · 0.6s"). A finished turn folds its steps into one pill, "Phil worked
 * through 4 steps · 5.3s", and the opened "What Phil did" panel ends in a
 * footer such as "4 sources · Nothing changed in your records".
 *
 * Every part is built from a fact the stream or the envelope actually carried,
 * and a part whose fact is missing is left out rather than guessed: no duration
 * when no step reported one, no source count when the turn cited none, and no
 * records line unless the turn's write channels prove which one is true.
 *
 * The total is the sum of the measured tool durations, not the turn's wall time,
 * which the client does not carry. No `any`.
 */

/** The middle dot that joins detail parts. */
export const PHIL_STEP_DOT = ' · ';

/** A measured duration as seconds with one decimal under ten ("0.6s", "12s"). */
export function formatStepSeconds(durationMs: number | undefined): string | null {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) {
    return null;
  }
  const seconds = Math.max(durationMs, 100) / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
}

interface StepDetailInput {
  surface?: string;
  durationMs?: number;
  status: 'running' | 'done';
}

/** The trailing detail on a row: the surface, then the duration once done. Null when neither. */
export function philStepDetailText(step: StepDetailInput): string | null {
  const parts: string[] = [];
  if (step.surface) parts.push(step.surface);
  const duration = step.status === 'done' ? formatStepSeconds(step.durationMs) : null;
  if (duration) parts.push(duration);
  return parts.length > 0 ? parts.join(PHIL_STEP_DOT) : null;
}

/** "Phil worked through 4 steps · 5.3s", the time left off when no step was measured. */
export function philStepsFoldLabel(steps: ReadonlyArray<{ durationMs?: number }>): string {
  const count = steps.length;
  const base = `Phil worked through ${count} step${count === 1 ? '' : 's'}`;
  const measured = steps
    .map((step) => step.durationMs)
    .filter((ms): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms > 0);
  if (measured.length === 0) return base;
  const total = formatStepSeconds(measured.reduce((sum, ms) => sum + ms, 0));
  return total ? `${base}${PHIL_STEP_DOT}${total}` : base;
}

/**
 * What the turn's write channels prove about the records.
 * `staged`: a governed change is waiting for approval. `none`: no write channel
 * carried anything, so nothing changed (Phil only writes through those
 * channels). `unknown`: some other channel ran, so the footer says nothing.
 */
export type PhilStepsRecordsFact = 'staged' | 'none' | 'unknown';

export interface PhilStepsWriteSignals {
  /** A staged commit card parsed from the envelope's draftAction. */
  hasStagedCommit: boolean;
  /** taskActions, a client execution receipt, an intake form or a work builder. */
  hasOtherWriteChannel: boolean;
  /** Any step of the action class (a tool that stages or applies a write). */
  ranActionStep: boolean;
}

export function philStepsRecordsFact(signals: PhilStepsWriteSignals): PhilStepsRecordsFact {
  if (signals.hasStagedCommit) return 'staged';
  if (signals.hasOtherWriteChannel || signals.ranActionStep) return 'unknown';
  return 'none';
}

/** The envelope facts a fold footer may state, gathered by the message body. */
export interface PhilStepsFoldFacts extends PhilStepsWriteSignals {
  /** One stable key per cited source; duplicates collapse, so a source counts once. */
  citationKeys: string[];
}

export function philStepsFoldFooterFromFacts(facts: PhilStepsFoldFacts): string | null {
  return philStepsFoldFooter(new Set(facts.citationKeys).size, philStepsRecordsFact(facts));
}

/** "4 sources · Nothing changed in your records", or null when no part is known. */
export function philStepsFoldFooter(
  citationCount: number,
  records: PhilStepsRecordsFact,
): string | null {
  const parts: string[] = [];
  if (Number.isFinite(citationCount) && citationCount > 0) {
    parts.push(`${citationCount} source${citationCount === 1 ? '' : 's'}`);
  }
  if (records === 'staged') parts.push('A change is waiting for your approval');
  if (records === 'none') parts.push('Nothing changed in your records');
  return parts.length > 0 ? parts.join(PHIL_STEP_DOT) : null;
}
