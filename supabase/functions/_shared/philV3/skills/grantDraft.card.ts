/**
 * Phil grant_draft surface constants + adapters (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`, which owns the shape every composed
 * deliverable is rendered in. This module holds only what is SPECIFIC to a grant
 * application: its titles, its download name, its structural summary, and the
 * doors a grant writer needs next.
 *
 * The card is the SUMMARY and the DOORS. It is not where the draft is read: the
 * narrative rides the `document` block built in `grantDraft.blocks.ts`.
 * `buildDraftCardProposal` refuses a summary that echoes the body, so a future
 * edit cannot quietly put the application back on a field bounded at 600
 * characters, which is how `appeal_draft` shipped a letter cut to a quarter.
 *
 * Emitting the card writes NOTHING. The governed write stays on `commit()`, and a
 * dropped card (no live citation) must not abstain a grounded write, so the skill
 * keeps `cards: []` and still commits.
 *
 * Pure proposal assembly. Live cite-or-strip is `buildCards`. No I/O, no provider,
 * no DB, no `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Card } from '../envelope.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import type { ResolveCitation } from '../validator.ts';
import { buildDraftCardProposal, type DraftDoor } from './draftSurface.io.ts';
import { renderDraftText } from './grantDraft.io.ts';

/** The document's header. Names the artifact, not the skill. */
export const GRANT_DOCUMENT_TITLE = 'Grant application';

/** The card's header. */
export const GRANT_CARD_TITLE = 'Grant application draft';

/**
 * The file name offered when a reader saves the draft. A bare name by
 * construction: `boundDocument` strips any path segment, and this carries none.
 */
export const GRANT_DOWNLOAD_NAME = 'grant-application-draft.md';

/**
 * The doors, in the order a grant writer needs them: the application itself, then
 * the approval the submission gate requires, then the answer library this draft
 * feeds. Three is the cap the card shell renders, so a fourth would be dropped
 * without saying so and is deliberately not proposed.
 *
 * Every target is read-only navigation. `grant_submit` owns the staged-commit
 * approval path and nothing here touches it.
 */
export const GRANT_DRAFT_DOORS: readonly DraftDoor[] = [
  { label: 'Open the application', target: 'grants:applications' },
  { label: 'Open approvals', target: 'grants:approvals' },
  { label: 'Open the answer library', target: 'grants:library' },
];

/**
 * Assemble the raw card proposal. Pure; `buildCards` validates and cites.
 *
 * `body` is the composed narrative, passed for the echo guard only. It is never
 * rendered here.
 */
export function buildGrantDraftCard(args: {
  opportunityId: string;
  citedQuestionCount: number;
  droppedCount: number;
  body: string;
  citations: readonly PhilV3Citation[];
}): CardProposal {
  const proposal = buildDraftCardProposal({
    dataKind: 'grant_draft',
    title: GRANT_CARD_TITLE,
    // Structural by construction: it counts what grounded and what did not, and
    // asserts nothing the citations do not already carry.
    summary: renderDraftText(args.citedQuestionCount, args.droppedCount),
    body: args.body,
    doors: GRANT_DRAFT_DOORS,
    citations: args.citations,
  });
  // The anchor the renderer keys on. `buildDraftCardProposal` sets only `kind`,
  // because it is shared, so the skill-specific identity is merged back here
  // rather than widened into the shared builder.
  return {
    ...proposal,
    data: {
      ...proposal.data,
      opportunityId: args.opportunityId,
      citedQuestionCount: args.citedQuestionCount,
    },
  };
}

/**
 * Validate + live cite-or-strip the grant_draft card. Returns `[]` when the
 * builder drops it (no live citation). Never throws for a citation failure. Never
 * writes.
 */
export async function emitGrantDraftCards(args: {
  opportunityId: string;
  citedQuestionCount: number;
  droppedCount: number;
  body: string;
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  const proposal = buildGrantDraftCard(args);
  return buildCards([proposal], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}
