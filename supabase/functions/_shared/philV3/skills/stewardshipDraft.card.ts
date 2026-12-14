/**
 * Phil stewardship_draft surface constants + adapters (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`. This module holds only what is SPECIFIC
 * to a stewardship note: its per-kind titles, download names, structural
 * summaries, and doors.
 *
 * Until 2026-08-26 this card carried the whole message in `summary`, bounded at
 * 600 by `CARD_CAPS`, so a thank-you longer than a short paragraph reached the
 * reader cut off with nothing saying so. The message now rides the `document`
 * block; `buildDraftCardProposal` refuses a summary that echoes the body, so the
 * defect cannot come back by a copy-paste from a neighbouring skill.
 *
 * Pure proposal assembly. Live cite-or-strip is `buildCards`. No I/O, no
 * provider, no DB, no `any`. No em dashes. Copy uses "giving / support / gift",
 * never "money".
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block, PhilV3Card } from '../envelope.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import type { ResolveCitation } from '../validator.ts';
import type { StewardshipKind } from './stewardshipDraft.io.ts';
import {
  buildDraftCardProposal,
  buildDraftDocumentBlocks,
  type DraftDoor,
} from './draftSurface.io.ts';

/** The card header, per kind. */
const KIND_TITLE: Record<StewardshipKind, string> = {
  thank_you: 'Thank-you draft',
  check_in: 'Check-in draft',
  welcome: 'Welcome draft',
};

/** The document header, per kind. Names the artifact, not the skill. */
const KIND_DOCUMENT_TITLE: Record<StewardshipKind, string> = {
  thank_you: 'Thank-you note',
  check_in: 'Check-in note',
  welcome: 'Welcome note',
};

/** Bare file names by construction; `boundDocument` strips any path segment. */
const KIND_DOWNLOAD_NAME: Record<StewardshipKind, string> = {
  thank_you: 'thank-you-note.md',
  check_in: 'check-in-note.md',
  welcome: 'welcome-note.md',
};

/**
 * Structural summaries. Each says what was composed and what to do next, and
 * asserts nothing the citations do not already carry.
 */
const KIND_SUMMARY: Record<StewardshipKind, string> = {
  thank_you:
    "A thank-you for a recent gift, drawn from this supporter's own giving record. " +
    'The full note is above, ready to read, save or send from your own mail.',
  check_in:
    'A warm check-in for a supporter who has gone quiet, drawn from their giving record. ' +
    'The full note is above, ready to read, save or send from your own mail.',
  welcome:
    'A welcome for a first-time giver, drawn from their first gift. ' +
    'The full note is above, ready to read, save or send from your own mail.',
};

/**
 * The doors, per kind. Every target is a member of `PHIL_NAVIGABLE_SURFACES`;
 * `philCardActions` drops an unknown target rather than rendering a dead
 * control. Outbound send stays parked, so no door here sends anything.
 */
const KIND_DOORS: Record<StewardshipKind, readonly DraftDoor[]> = {
  thank_you: [
    { label: 'Open thank-you queue', target: 'donors:today' },
    { label: 'Open this supporter', target: 'donors:directory' },
  ],
  check_in: [
    { label: 'Open who has gone quiet', target: 'donors:today' },
    { label: 'Open this supporter', target: 'donors:directory' },
  ],
  welcome: [
    { label: 'Open newest supporters', target: 'donors:today' },
    { label: 'Open this supporter', target: 'donors:directory' },
  ],
};

/**
 * Assemble the stewardship note's blocks: one `document` carrying the FULL
 * message. Returns `[]` for an empty message, keeping an abstain block-free.
 */
export function buildStewardshipDraftBlocks(args: {
  stewardshipKind: StewardshipKind;
  message: string;
  citations: readonly PhilV3Citation[];
}): PhilV3Block[] {
  return buildDraftDocumentBlocks({
    title: KIND_DOCUMENT_TITLE[args.stewardshipKind],
    body: args.message,
    downloadName: KIND_DOWNLOAD_NAME[args.stewardshipKind],
    citations: args.citations,
  });
}

/**
 * Assemble the raw card proposal. Pure; `buildCards` validates and cites.
 * `message` is passed for the echo guard and is never rendered on the card.
 */
export function buildStewardshipDraftCard(args: {
  stewardshipKind: StewardshipKind;
  donorId: string;
  message: string;
  citations: readonly PhilV3Citation[];
}): CardProposal {
  const proposal = buildDraftCardProposal({
    dataKind: 'stewardship_draft',
    title: KIND_TITLE[args.stewardshipKind],
    summary: KIND_SUMMARY[args.stewardshipKind],
    body: args.message,
    doors: KIND_DOORS[args.stewardshipKind],
    citations: args.citations,
  });
  // The kind and the donor ride on `data` so the client can key on them; the
  // shared builder owns only the fields every draft card shares.
  proposal.data = {
    kind: 'stewardship_draft',
    stewardshipKind: args.stewardshipKind,
    donorId: args.donorId,
  };
  return proposal;
}

/**
 * Validate + live cite-or-strip the stewardship card. Returns `[]` when the
 * builder drops it (no live citation). Never writes. Never sends.
 */
export async function emitStewardshipDraftCards(args: {
  stewardshipKind: StewardshipKind;
  donorId: string;
  message: string;
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  return buildCards([buildStewardshipDraftCard(args)], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}
