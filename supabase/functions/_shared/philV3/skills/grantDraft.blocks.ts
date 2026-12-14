/**
 * Phil grant_draft typed-block assembly (Edge / Deno runtime).
 *
 * The application narrative is the longest thing Phil writes, and until this module
 * it did not reach the chat turn at all. `grant_draft` returned one structural
 * sentence ("I drafted 2 cited answers for this application") and put the answers
 * straight onto the write payload, so the person who asked for the draft had to
 * leave the conversation and open the applications board to read a word of it. That
 * is not truncation, it is absence, and it is worse: nothing on screen said the
 * narrative existed.
 *
 * The answers now also ride a `document` block, which is bounded at
 * `BLOCK_CAPS.documentBodyMax` (24000) rather than the card summary's 600, renders
 * at a readable measure with expand and download, and carries the citations where
 * the draft is actually read. The write path is untouched: this is a second
 * surface on the same composed text, never a substitute for it.
 *
 * Pure. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block } from '../envelope.ts';
import { buildDraftDocumentBlocks } from './draftSurface.io.ts';
import { GRANT_DOCUMENT_TITLE, GRANT_DOWNLOAD_NAME } from './grantDraft.card.ts';

/** Bound on one rendered section heading, so a malformed NOFO cannot dominate the page. */
const SECTION_HEADING_MAX = 160;

/** One grounded answer as the document renders it: its question, then its text. */
export interface GrantNarrativeSection {
  /** The section name the NOFO gave, or the question itself when it named none. */
  heading: string;
  /** The composed, cite-or-stripped answer. */
  content: string;
}

/**
 * Assemble the grounded answers into one markdown narrative, in the order they were
 * drafted. Each answer sits under its question as a level-2 heading, which is what
 * makes a 12-section application readable as a document rather than a wall.
 *
 * Sections with no content are dropped rather than rendered as an empty heading: a
 * blank heading reads as "Phil wrote nothing here and does not know it", when the
 * honest state ("I left N section(s) blank") is already on the card summary.
 *
 * Returns '' when nothing survived, which keeps an abstaining turn block-free. Pure.
 */
export function assembleGrantNarrative(sections: readonly GrantNarrativeSection[]): string {
  const parts: string[] = [];
  for (const section of sections) {
    const content = section.content.trim();
    if (content.length === 0) continue;
    const heading = section.heading.trim().slice(0, SECTION_HEADING_MAX);
    parts.push(heading.length > 0 ? `## ${heading}\n\n${content}` : content);
  }
  return parts.join('\n\n');
}

/**
 * Assemble the application's blocks: one `document` carrying the FULL narrative.
 * Returns `[]` for an empty body, which keeps an abstaining turn block-free.
 */
export function buildGrantDraftBlocks(args: {
  sections: readonly GrantNarrativeSection[];
  citations: readonly PhilV3Citation[];
}): PhilV3Block[] {
  return buildDraftDocumentBlocks({
    title: GRANT_DOCUMENT_TITLE,
    body: assembleGrantNarrative(args.sections),
    downloadName: GRANT_DOWNLOAD_NAME,
    citations: args.citations,
  });
}
