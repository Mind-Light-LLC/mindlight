/**
 * Phil appeal_draft typed-block assembly (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`. The document block is where the appeal
 * is actually read: bounded at `BLOCK_CAPS.documentBodyMax` (24000) rather than
 * the card summary's 600, rendered at a readable measure with expand and
 * download, and carrying the citations against the sentences they support.
 *
 * Pure. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block } from '../envelope.ts';
import { buildDraftDocumentBlocks } from './draftSurface.io.ts';
import { APPEAL_DOCUMENT_TITLE, APPEAL_DOWNLOAD_NAME } from './appealDraft.card.ts';

/**
 * Assemble the appeal's blocks: one `document` carrying the FULL composed body.
 * Returns `[]` for an empty body, which keeps an abstaining turn block-free.
 */
export function buildAppealDraftBlocks(args: {
  body: string;
  citations: readonly PhilV3Citation[];
}): PhilV3Block[] {
  return buildDraftDocumentBlocks({
    title: APPEAL_DOCUMENT_TITLE,
    body: args.body,
    downloadName: APPEAL_DOWNLOAD_NAME,
    citations: args.citations,
  });
}
