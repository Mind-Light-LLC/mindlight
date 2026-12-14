import type { PhilStatus } from '../../../../types/philEnvelope';

/**
 * The visible answer for a normal answer turn must never collapse below what
 * already streamed to the user. Model this on the Claude Code posture: the
 * answer prose stays; verification and tools are side-metadata, never a
 * destroyer of the answer.
 *
 * Context: the streamed assistant prose is accumulated token-by-token into the
 * provisional row's `content`, then the provisional row is spliced out on
 * finalize. Historically only the post cite-or-strip envelope text survived,
 * which is often much shorter or empty; when empty a canned shim was persisted.
 * That is the reported "text appears then deletes itself to one small
 * paragraph." This floor rule keeps the streamed prose as the answer when the
 * verified text collapsed below it.
 *
 * Marker-safety: both the streaming path and the finalized path render through
 * the same shared `renderText`, so the streamed text is exactly what already
 * rendered correctly on screen. Reusing it introduces no raw-marker artifacts.
 */

/** Below this fraction of the streamed length, verified text counts as collapsed. */
const NORMAL_ANSWER_FLOOR_RATIO = 0.6;

export interface ComputePhilResponseFloorArgs {
  /** Pre-floor verified answer text (post cite-or-strip envelope text), trimmed. */
  verifiedText: string;
  /** The streamed model prose accumulated into the provisional row, trimmed. */
  streamedText: string;
  /** Authoritative v3 terminal status (or null when the turn is a plain answer). */
  philStatus: PhilStatus | null;
  /** Whether the user sent an attachment on this turn (drives the empty fallback). */
  sentAttachment: boolean;
}

export interface PhilResponseFloorResult {
  /** The answer body to persist as the assistant message `content`. */
  responseContent: string;
  /** True when the streamed floor won over the verified text on a normal turn. */
  streamedFloorUsed: boolean;
}

/**
 * A "normal answer turn" is one where Phil actually answered: status `completed`
 * or `null` (no terminal status). `abstained` / `blocked` / `clarify` are
 * deliberate withholding, not the bug, so the streamed prose is never surfaced
 * for them.
 */
function isNormalAnswerTurn(philStatus: PhilStatus | null): boolean {
  return philStatus === 'completed' || philStatus === null;
}

export function computePhilResponseFloor(
  args: ComputePhilResponseFloorArgs,
): PhilResponseFloorResult {
  const { verifiedText, streamedText, philStatus, sentAttachment } = args;

  let chosen = verifiedText;
  let streamedFloorUsed = false;

  if (isNormalAnswerTurn(philStatus) && streamedText) {
    const verifiedCollapsed =
      verifiedText.length === 0 ||
      verifiedText.length < streamedText.length * NORMAL_ANSWER_FLOOR_RATIO;
    if (verifiedCollapsed) {
      chosen = streamedText;
      streamedFloorUsed = true;
    }
  }

  const responseContent =
    chosen ||
    (sentAttachment
      ? 'I have the attachment in this conversation, but I could not confirm that its contents were processed. What would you like to do next?'
      : 'Got it. Anything else?');

  return { responseContent, streamedFloorUsed };
}

/** The parts of the provisional streaming row the floor reads. */
export interface PhilStreamedRowForFloor {
  content?: unknown;
  contentProvisional?: boolean;
}

/**
 * The streamed text that may act as the floor: the row's trimmed `content`, or ''
 * when that content is PROVISIONAL (unverified `model_provisional` prose). Provisional
 * text is never a floor, because the verified answer must replace it whole, so a
 * claim cite-or-strip dropped never comes back on the finalized message.
 */
export function streamedFloorText(row: PhilStreamedRowForFloor | undefined): string {
  if (!row || row.contentProvisional === true) return '';
  return typeof row.content === 'string' ? row.content.trim() : '';
}
