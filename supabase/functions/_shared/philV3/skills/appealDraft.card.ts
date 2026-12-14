/**
 * Phil appeal_draft surface constants + adapters (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`, which owns the shape every composed
 * deliverable is rendered in. This module holds only what is SPECIFIC to an
 * appeal: its titles, its download name, its structural summary, and the three
 * doors a fundraiser needs next.
 *
 * The card is the SUMMARY and the DOORS. It is not where the draft is read.
 * Until 2026-08-26 it carried the appeal body in `summary`, which `CARD_CAPS`
 * bounds at 600 while `APPEAL_BODY_MAX` allows 2400, so the letter was silently
 * cut at roughly a quarter of its length. The body now rides the `document`
 * block. `buildDraftCardProposal` refuses a summary that echoes the body, so
 * that defect cannot be reintroduced here by a future edit.
 *
 * Pure proposal assembly. Live cite-or-strip is `buildCards`. No I/O, no
 * provider, no DB, no `any`. No em dashes. Copy uses "giving / support / gift",
 * never "money".
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Card } from '../envelope.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import type { ResolveCitation } from '../validator.ts';
import { buildDraftCardProposal, type DraftDoor } from './draftSurface.io.ts';

/** The document's header. Names the artifact, not the skill. */
export const APPEAL_DOCUMENT_TITLE = 'Fundraising appeal';

/** The card's header. */
export const APPEAL_CARD_TITLE = 'Fundraising appeal draft';

/**
 * The file name offered when a reader saves the draft. A bare name by
 * construction: `boundDocument` strips any path segment, and this carries none.
 */
export const APPEAL_DOWNLOAD_NAME = 'fundraising-appeal.md';

/**
 * The structural summary. Says what was composed and where the draft is, and
 * asserts nothing the citations do not already carry.
 */
export const APPEAL_CARD_SUMMARY =
  'A general appeal drawn from your mission and your recorded outcomes. ' +
  'The full draft is above, ready to read, save or hand to whoever sends it.';

/**
 * The doors, in the order a fundraiser needs them: WHO receives this, then which
 * campaign it belongs to, then the donor surface at large. Three is the cap the
 * card shell renders, so a fourth would be dropped silently and is deliberately
 * not proposed.
 */
export const APPEAL_DOORS: readonly DraftDoor[] = [
  { label: 'Choose recipients', target: 'donors:segments' },
  { label: 'Open Campaigns', target: 'programs:campaigns' },
  { label: 'Open Donors', target: 'donors' },
];

/**
 * Assemble the raw card proposal. Pure; `buildCards` validates and cites.
 *
 * `body` is passed for the echo guard only and is never rendered on the card.
 */
export function buildAppealDraftCard(args: {
  body: string;
  citations: readonly PhilV3Citation[];
}): CardProposal {
  return buildDraftCardProposal({
    dataKind: 'appeal_draft',
    title: APPEAL_CARD_TITLE,
    summary: APPEAL_CARD_SUMMARY,
    body: args.body,
    doors: APPEAL_DOORS,
    citations: args.citations,
  });
}

/**
 * Validate + live cite-or-strip the appeal card. Returns `[]` when the builder
 * drops it (no live citation). Never writes. Never sends.
 */
export async function emitAppealDraftCards(args: {
  body: string;
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  return buildCards([buildAppealDraftCard(args)], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}
