/**
 * Phil loi_draft surface constants + adapters (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`, which owns the shape every composed
 * deliverable is rendered in. This module holds only what is SPECIFIC to a Letter
 * of Inquiry: its titles, its download name, its structural summary, and the doors
 * a grant writer needs after the letter exists.
 *
 * The card is the SUMMARY and the DOORS. The letter itself rides the `document`
 * block built in `loiDraft.blocks.ts`. It used to reach the reader only as raw
 * chat prose on `text`: readable, but with no header, no download, and its
 * citations sitting on the card instead of on the thing being read.
 * `buildDraftCardProposal` refuses a summary that echoes the body, so no future
 * edit can move the letter onto the 600 character summary field.
 *
 * Emitting the card writes NOTHING and sends NOTHING. A dropped card (no live
 * citation) stays `[]` and does not abstain a grounded letter.
 *
 * Pure proposal assembly. Live cite-or-strip is `buildCards`. No I/O, no provider,
 * no DB, no `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Card } from '../envelope.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import { CARD_CAPS } from '../cards.io.ts';
import type { ResolveCitation } from '../validator.ts';
import { buildDraftCardProposal, type DraftDoor } from './draftSurface.io.ts';
import { renderLoiText } from './loiDraft.io.ts';

/** The document's header. Names the artifact, not the skill. */
export const LOI_DOCUMENT_TITLE = 'Letter of Inquiry';

/** The card's header. */
export const LOI_CARD_TITLE = 'Letter of Inquiry draft';

/**
 * The file name offered when a reader saves the letter. A bare name by
 * construction: `boundDocument` strips any path segment, and this carries none.
 */
export const LOI_DOWNLOAD_NAME = 'letter-of-inquiry.md';

/**
 * The doors, in the order a grant writer needs them after an LOI exists: the
 * Grants workspace, then the pipeline this funder gets tracked in, then the
 * playbook for what a yes leads to. Three is the cap the card shell renders.
 *
 * Every target is read-only navigation, and there is deliberately no send door:
 * an LOI goes to the funder from the human, not through the org's own comms, and
 * this skill has no send path by construction.
 */
export const LOI_DRAFT_DOORS: readonly DraftDoor[] = [
  { label: 'Open Grants', target: 'grants' },
  { label: 'Track in applications', target: 'grants:applications' },
  { label: 'Open funder playbooks', target: 'grants:playbooks' },
];

function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * Assemble the raw card proposal. Pure; `buildCards` validates and cites.
 *
 * `body` is the assembled letter, passed for the echo guard only. It is never
 * rendered here.
 */
export function buildLoiDraftCard(args: {
  opportunityId?: string;
  foundationId?: string;
  funderLabel: string;
  groundedCount: number;
  droppedCount: number;
  body: string;
  citations: readonly PhilV3Citation[];
}): CardProposal {
  const proposal = buildDraftCardProposal({
    dataKind: 'loi_draft',
    title: LOI_CARD_TITLE,
    // Structural by construction: it counts what grounded and what did not, and
    // says the letter is a draft the human sends themselves.
    summary: renderLoiText(args.groundedCount, args.droppedCount),
    body: args.body,
    doors: LOI_DRAFT_DOORS,
    citations: args.citations,
  });
  // The funder anchor the renderer keys on. `buildDraftCardProposal` sets only
  // `kind`, because it is shared, so the skill-specific identity is merged back
  // here rather than widened into the shared builder.
  return {
    ...proposal,
    data: {
      ...proposal.data,
      opportunityId: args.opportunityId ?? null,
      foundationId: args.foundationId ?? null,
      funderLabel: boundText(args.funderLabel, CARD_CAPS.titleMax),
      groundedCount: args.groundedCount,
    },
  };
}

/**
 * Validate + live cite-or-strip the LOI card. Returns `[]` when the builder drops
 * it (no live citation). Never throws for a citation failure. Never writes. Never
 * sends.
 */
export async function emitLoiDraftCards(args: {
  opportunityId?: string;
  foundationId?: string;
  funderLabel: string;
  groundedCount: number;
  droppedCount: number;
  body: string;
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  const proposal = buildLoiDraftCard(args);
  return buildCards([proposal], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}
