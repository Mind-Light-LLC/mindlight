/**
 * @module features/artifacts/citations/citationRanges
 *
 * The same citation reading as `citationMarks.ts`, but over a live ProseMirror
 * document and carrying POSITIONS, which is what decorations need.
 *
 * WHY THERE ARE TWO WALKERS, AND WHAT KEEPS THEM HONEST.
 *
 * `citationMarks.ts` walks stored JSON and has no ProseMirror import, so it runs
 * in a renderer, a test, or a server. This one walks a `ProseMirrorNode` because
 * a decoration needs `from`/`to` document positions, which JSON does not carry.
 * Neither can do the other's job.
 *
 * Two walkers is two chances to disagree, so the DECISION is not duplicated:
 * this module finds ranges and text, then defers to `isCitationIntact` for the
 * verdict, and to `normalizeCitedText` for how text is compared. Hashing and
 * normalization exist once. `citationRanges.test.ts` additionally runs both
 * walkers over the same document and asserts identical verdicts, so a future
 * edit to either adjacency rule fails rather than drifts.
 */

import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  CITATION_MARK,
  isCitationIntact,
  normalizeCitedText,
  type CitationAttrs,
} from './citationMarks';

/** A citation resolved against a live document, with its positions. */
export interface CitationRange extends CitationAttrs {
  /**
   * The sealed evidence-value hash, when the mark carries one. Absent means the
   * citation predates value sealing, which the verdict layer reports as
   * `unsealed` rather than treating as fine.
   */
  v?: string | null;
  /** Document position where the cited text starts. */
  from: number;
  /** Document position where the cited text ends. */
  to: number;
  /** The covered text, normalized the same way hashing normalizes it. */
  text: string;
  /** True while the covered text still hashes to `h`. */
  intact: boolean;
}

/** The citation attrs on a node, or null when it carries none. */
function citationOf(node: ProseMirrorNode): (CitationAttrs & { v: string | null }) | null {
  for (const mark of node.marks) {
    if (mark.type.name !== CITATION_MARK) continue;
    const ref = mark.attrs.ref;
    const h = mark.attrs.h;
    const v = mark.attrs.v;
    if (typeof ref === 'string' && ref.length > 0 && typeof h === 'string') {
      return { ref, h, v: typeof v === 'string' && v.length > 0 ? v : null };
    }
  }
  return null;
}

/**
 * Every citation in the document, with positions and verdicts.
 *
 * ADJACENCY, mirroring `readCitationSpans`. ProseMirror splits a text node
 * wherever any other mark starts or stops, so one cited sentence containing a
 * bold word is several nodes. Consecutive nodes sharing the same `ref` and `h`
 * are merged into one range; anything else closes the run. A run also closes at
 * a block boundary, because a citation never spans one.
 *
 * One pass, O(nodes + cited characters).
 */
export function readCitationRanges(doc: ProseMirrorNode): CitationRange[] {
  const ranges: CitationRange[] = [];

  let open: (CitationAttrs & { v: string | null }) | null = null;
  let from = 0;
  let to = 0;
  let parts: string[] = [];

  const flush = (): void => {
    if (!open) return;
    const text = normalizeCitedText(parts.join(''));
    ranges.push({ ...open, from, to, text, intact: isCitationIntact(open, text) });
    open = null;
    parts = [];
  };

  doc.descendants((node, pos) => {
    if (!node.isText) {
      // A non-text node ends any run: entering a new block means the cited span
      // is over, and an inline atom (an image, a mention) is not cited text.
      flush();
      return true;
    }
    const citation = citationOf(node);
    if (!citation) {
      flush();
      return false;
    }
    const text = node.text ?? '';
    if (open && open.ref === citation.ref && open.h === citation.h && to === pos) {
      // Directly adjacent continuation of the same citation.
      to = pos + node.nodeSize;
      parts.push(text);
    } else {
      flush();
      open = citation;
      from = pos;
      to = pos + node.nodeSize;
      parts = [text];
    }
    return false;
  });
  flush();

  return ranges;
}

/** Ranges whose covered text has been edited since the citation was attached. */
export function staleRanges(doc: ProseMirrorNode): CitationRange[] {
  return readCitationRanges(doc).filter((range) => !range.intact);
}
