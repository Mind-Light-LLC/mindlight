/**
 * Phil loi_draft typed-block assembly (Edge / Deno runtime).
 *
 * Thin adapter over `draftSurface.io.ts`. The letter reached the reader before
 * this module, on `text`, so nothing was truncated; what it lacked was a surface.
 * A one to two page letter to a funder arrived as loose chat prose with no header
 * naming it, no way to save it, and its citations attached to the card beside it
 * rather than to the sentences they support. The document block is bounded at
 * `BLOCK_CAPS.documentBodyMax` (24000), renders at a readable measure with expand
 * and download, and carries the citations where the letter is actually read.
 *
 * `text` deliberately still carries the letter, exactly as `appeal_draft` does:
 * the chat surface renders it in an editable field, and taking it away to avoid
 * duplication would remove the place the writer edits.
 *
 * Pure. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block } from '../envelope.ts';
import { buildDraftDocumentBlocks } from './draftSurface.io.ts';
import { LOI_DOCUMENT_TITLE, LOI_DOWNLOAD_NAME } from './loiDraft.card.ts';

/**
 * Assemble the LOI's blocks: one `document` carrying the FULL assembled letter.
 * Returns `[]` for an empty body, which keeps an abstaining turn block-free.
 */
export function buildLoiDraftBlocks(args: {
  letter: string;
  citations: readonly PhilV3Citation[];
}): PhilV3Block[] {
  return buildDraftDocumentBlocks({
    title: LOI_DOCUMENT_TITLE,
    body: args.letter,
    downloadName: LOI_DOWNLOAD_NAME,
    citations: args.citations,
  });
}
