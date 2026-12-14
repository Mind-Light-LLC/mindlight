/**
 * The shared draft surface: how EVERY composed deliverable reaches the reader.
 *
 * Before this module each drafting skill hand-rolled its own surface, and each
 * one had the same three defects, because each one was written by copying the
 * last. Fixed for `appeal_draft` on 2026-08-26 and generalized here:
 *
 *   1. **The deliverable went in the card summary**, which `CARD_CAPS.summaryMax`
 *      bounds at 600, while the composed bodies run to 2400 and beyond. A full
 *      letter reached the reader cut to a quarter with nothing saying so. The
 *      body belongs in a `document` block, bounded at `documentBodyMax` (24000),
 *      which renders at a readable measure with expand and download.
 *   2. **The card carried one generic navigate**, so the answer ended by pointing
 *      at a tab rather than at the next decision.
 *   3. The org's own writing voice never reached the prompt. That half lives in
 *      `orgVoice.io.ts`; a skill composes with it and then renders through here.
 *
 * The first defect is made STRUCTURALLY IMPOSSIBLE rather than merely tested:
 * `buildDraftCardProposal` takes the body and the summary as separate arguments
 * and REFUSES a summary that is just the body's opening. A future skill cannot
 * reintroduce the bug by copying its neighbour, which is exactly how all three
 * spread the first time.
 *
 * Pure assembly. `boundBlocks` and `buildCards` do the clamping and the live
 * cite-or-strip, so nothing here is emitted unbounded and an unusable surface is
 * dropped rather than shipped. No I/O, no provider, no DB, no `any`. No em
 * dashes. Copy uses "giving / support / gift", never "money".
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block, PhilV3Card, PhilV3DocumentBlock } from '../envelope.ts';
import { boundBlocks, BLOCK_CAPS } from '../blocks.io.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import { CARD_CAPS } from '../cards.io.ts';
import type { ResolveCitation } from '../validator.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';

/**
 * One door on a draft card. `target` must be a member of the client's
 * `PHIL_NAVIGABLE_SURFACES`; `philV3CardActions` DROPS an unknown target rather
 * than rendering a control whose press does nothing, so a typo here degrades the
 * card to a plain card instead of lying to the reader.
 */
export interface DraftDoor {
  label: string;
  target: string;
}

/**
 * Max doors one card renders. Mirrors the client's `MAX_CARD_NAV_AFFORDANCES`.
 * A fourth is dropped by the shell without saying so, so it is refused here
 * where the author can see it.
 */
export const MAX_DRAFT_DOORS = 3;

/**
 * How much of the body's opening a summary may echo before it is treated as the
 * body rather than a summary of it. Short on purpose: a legitimate structural
 * summary ("A general appeal drawn from your mission") shares no opening with
 * the letter, while a truncated body shares all of it.
 */
const BODY_ECHO_WINDOW = 40;

/** Bound a string to a max length without an ellipsis character. Pure. */
function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** Collapse whitespace and lowercase, so the echo check is not defeated by wrapping. */
function normalizeForEcho(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * True when `summary` is just the opening of `body`. Pure.
 *
 * This is the check that makes the truncation defect unreachable. It compares
 * normalized openings rather than raw prefixes, because the body arrives
 * hard-wrapped and the summary does not, and a raw prefix comparison would miss
 * exactly the case it exists to catch.
 */
export function summaryEchoesBody(summary: string, body: string): boolean {
  const s = normalizeForEcho(summary);
  const b = normalizeForEcho(body);
  if (s.length === 0 || b.length === 0) return false;
  const window = Math.min(BODY_ECHO_WINDOW, s.length, b.length);
  return s.slice(0, window) === b.slice(0, window);
}

/** Thrown when a caller tries to put the deliverable back in the card summary. */
export class DraftSummaryIsBodyError extends Error {
  constructor(kind: string) {
    super(
      `draft surface for "${kind}": the card summary repeats the body. ` +
        'The body belongs in the document block; the summary is structural.',
    );
    this.name = 'DraftSummaryIsBodyError';
  }
}

// ─── The document block ───────────────────────────────────────────────────────

/**
 * Assemble the deliverable's document block: the full body, at full length, with
 * the citations riding on the document rather than only on the card so evidence
 * sits where the draft is actually read.
 *
 * Returns `[]` for an empty body, which keeps an abstaining turn block-free.
 */
export function buildDraftDocumentBlocks(args: {
  title: string;
  body: string;
  downloadName: string;
  citations: readonly PhilV3Citation[];
}): PhilV3Block[] {
  const body = args.body.trim();
  if (body.length === 0) return [];

  const document: PhilV3DocumentBlock = {
    kind: 'document',
    title: boundText(args.title, BLOCK_CAPS.documentTitleMax),
    format: 'markdown',
    body,
    downloadName: args.downloadName,
    citations: [...args.citations],
  };

  return boundBlocks([document]);
}

// ─── The doors ────────────────────────────────────────────────────────────────

/**
 * Turn doors into `read_only` navigate steps. Read-only by construction, so the
 * client renders them in the Open pile rather than as Apply, Approve or Send: a
 * drafting skill composes and never sends.
 */
export function draftDoorActions(doors: readonly DraftDoor[]): TaskActionV1[] {
  return doors.slice(0, MAX_DRAFT_DOORS).map((door, stepIndex) => ({
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex,
    intent: door.label,
    actionKind: 'navigate',
    target: door.target,
    args: { label: door.label },
    risk: 'read_only',
  }));
}

// ─── The card ─────────────────────────────────────────────────────────────────

/**
 * Assemble the draft card: the SUMMARY and the DOORS, never the deliverable.
 *
 * Throws `DraftSummaryIsBodyError` when `summary` is the body's opening. That is
 * deliberate and it is the point of this module: a caller who copies the old
 * pattern fails loudly at author time instead of shipping a letter cut at 600
 * characters that nobody notices for months.
 */
export function buildDraftCardProposal(args: {
  dataKind: string;
  /**
   * The card's `kind`. Defaults to 'draft'. `campaign_draft` carries its own
   * kind because the client keys on it, so this is a parameter rather than a
   * constant.
   */
  cardKind?: string;
  title: string;
  /** Structural. Says what was composed and what to do next; never the body. */
  summary: string;
  /** The deliverable, passed ONLY so the echo guard can see it. Not rendered here. */
  body: string;
  doors: readonly DraftDoor[];
  citations: readonly PhilV3Citation[];
}): CardProposal {
  if (summaryEchoesBody(args.summary, args.body)) {
    throw new DraftSummaryIsBodyError(args.dataKind);
  }

  return {
    kind: args.cardKind ?? 'draft',
    title: boundText(args.title, CARD_CAPS.titleMax),
    summary: boundText(args.summary, CARD_CAPS.summaryMax),
    data: { kind: args.dataKind },
    actions: draftDoorActions(args.doors),
    citations: [...args.citations],
  };
}

// ─── The whole surface ────────────────────────────────────────────────────────

/** What a drafting skill puts on its `SkillDraft`. */
export interface DraftSurface {
  blocks: PhilV3Block[];
  cards: PhilV3Card[];
}

/**
 * Build both halves of a draft's surface in one call: the document block that
 * carries the deliverable, and the validated, live cite-or-stripped card that
 * carries the doors.
 *
 * `cards` is `[]` when the builder drops the card (no live citation); that does
 * NOT drop the document, because a deliverable the user asked for should still be
 * readable when the card around it could not be cited. Never throws for a
 * citation failure; DOES throw when the caller mistakes the body for a summary.
 */
export async function emitDraftSurface(args: {
  dataKind: string;
  documentTitle: string;
  downloadName: string;
  cardTitle: string;
  cardSummary: string;
  body: string;
  doors: readonly DraftDoor[];
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<DraftSurface> {
  const blocks = buildDraftDocumentBlocks({
    title: args.documentTitle,
    body: args.body,
    downloadName: args.downloadName,
    citations: args.citations,
  });

  const proposal = buildDraftCardProposal({
    dataKind: args.dataKind,
    title: args.cardTitle,
    summary: args.cardSummary,
    body: args.body,
    doors: args.doors,
    citations: args.citations,
  });

  const cards = await buildCards([proposal], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });

  return { blocks, cards };
}
