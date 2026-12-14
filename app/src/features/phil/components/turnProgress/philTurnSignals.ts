/**
 * The two turn-level signals the progress view reads besides tool steps and
 * phases: the stream's typed `status` frame (cell 1 of "Phil chat works end to
 * end") and whether a backup model answered the turn.
 *
 * Read structurally off the message so this view is correct before, and after,
 * those fields land on `PhilMessage`. A message without them yields
 * `NO_PHIL_TURN_SIGNALS`: no status line and no backup note, which is exactly
 * today's behaviour. Nothing here is inferred from the prompt or a timer.
 *
 * Field contract (what the producer writes onto the streaming or final row):
 *   - `liveStatus`: 'starting_up' | 'still_working' | 'retrying', or an object
 *     `{ status: <one of those> }`. Any other value reads as no status.
 *   - `answeredByBackupModel: true`, or `servedModel: { fallback: true }`.
 * No `any`: every field is narrowed from `unknown`.
 */

export type PhilTurnLiveStatus = 'starting_up' | 'still_working' | 'retrying';

export interface PhilTurnSignals {
  /** The latest typed status frame for an in-flight turn, or null when none arrived. */
  status: PhilTurnLiveStatus | null;
  /** True only when the turn itself reported that a backup model wrote the answer. */
  answeredByBackup: boolean;
}

export const NO_PHIL_TURN_SIGNALS: PhilTurnSignals = Object.freeze({
  status: null,
  answeredByBackup: false,
});

const LIVE_STATUSES: ReadonlySet<string> = new Set(['starting_up', 'still_working', 'retrying']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPhilTurnLiveStatus(value: unknown): value is PhilTurnLiveStatus {
  return typeof value === 'string' && LIVE_STATUSES.has(value);
}

function readStatus(value: unknown): PhilTurnLiveStatus | null {
  if (isPhilTurnLiveStatus(value)) return value;
  if (isRecord(value) && isPhilTurnLiveStatus(value.status)) return value.status;
  return null;
}

function readBackup(record: Record<string, unknown>): boolean {
  if (record.answeredByBackupModel === true) return true;
  const served = record.servedModel;
  return isRecord(served) && served.fallback === true;
}

/** Narrow a chat message (or anything) into the progress view's turn signals. */
export function readPhilTurnSignals(message: unknown): PhilTurnSignals {
  if (!isRecord(message)) return NO_PHIL_TURN_SIGNALS;
  const status = readStatus(message.liveStatus);
  const answeredByBackup = readBackup(message);
  if (status === null && !answeredByBackup) return NO_PHIL_TURN_SIGNALS;
  return { status, answeredByBackup };
}
