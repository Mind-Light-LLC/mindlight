/**
 * @module features/artifacts/citations/citationMarks
 *
 * The citation contract for artifact documents. Pure: no React, no I/O, no
 * ProseMirror import, so it runs in the editor, in a test, and in a renderer
 * without dragging any of them along.
 *
 * WHY A MARK ON A RANGE, RATHER THAN A SIDE TABLE OF OFFSETS.
 *
 * The obvious design stores citations as rows carrying (start, end) offsets into
 * the document. That design is wrong here, and expensively so: every keystroke
 * before an offset invalidates it, so keeping N citations correct across an edit
 * session costs an O(N) remap per transaction and gets silently wrong the first
 * time a remap is missed.
 *
 * A mark rides the document. ProseMirror already maps every position through
 * every transform, so a citation attached as a mark stays attached to its words
 * for free, through typing, reflow, paste, and undo. There is no offset to keep
 * correct because there is no offset.
 *
 * WHAT MAKES A CITATION STOP BEING TRUE.
 *
 * A mark surviving an edit is not the same as the claim surviving it. If Phil
 * writes "we served 412 people" cited to an outcome row, and a person edits 412
 * to 500, the mark is still there and now vouches for a number no evidence
 * backs. So the mark carries `h`, a hash of the text it covered when it was
 * created, and a citation is INTACT only while that hash still matches. Editing
 * inside a cited range breaks the seal, visibly, which is the whole point.
 *
 * Staleness is derived on read and never stored. A stored flag would be a field
 * that can disagree with the document sitting beside it.
 *
 * COST. `readCitationSpans` is one pass over the tree, O(nodes + cited chars).
 * Verification hashes only the cited text, never the whole document, so a 40
 * page report with 12 citations costs 12 short hashes rather than a full diff.
 */

/** The mark type name. MUST match the jsonpath in the org_artifacts migration. */
export const CITATION_MARK = 'citation';

/** What a citation mark stores. Deliberately two fields: anything derivable is derived. */
export interface CitationAttrs {
  /** The evidence row, as `kind:id` (e.g. `outcome:9f2a…`). Opaque here. */
  ref: string;
  /** Hash of the covered text when the citation was attached. */
  h: string;
}

/** One resolved citation: its attrs, the text it currently covers, and its verdict. */
export interface CitationSpan extends CitationAttrs {
  /** Sealed evidence-value hash, when present. See `evidenceVerdict.ts`. */
  v?: string | null;
  /** The text this citation currently covers, normalized. */
  text: string;
  /** True while the covered text still hashes to `h`. */
  intact: boolean;
}

/** Document-level integrity summary, for the trust view and for export. */
export interface CitationIntegrity {
  total: number;
  intact: number;
  stale: number;
  /** Distinct refs whose text has been edited since they were attached. */
  staleRefs: string[];
}

/**
 * Whitespace-normalize for hashing.
 *
 * Runs of whitespace collapse to one space and the ends are trimmed, so
 * reflowing a paragraph or a prettier pass does not read as a content change.
 * Case is NOT folded: changing "no" to "No" can change meaning, and a citation
 * is a claim about meaning.
 */
export function normalizeCitedText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * FNV-1a, 32-bit, rendered base36.
 *
 * Chosen over a cryptographic hash on purpose. This detects human editing, not
 * an adversary forging a seal, and it runs on every save; SHA-256 through
 * SubtleCrypto would make it async and put a promise in the save path for no
 * gain against the actual threat. Collisions cost a missed staleness flag on
 * one span, and at 32 bits over a sentence that is far rarer than the editing
 * mistakes this exists to catch.
 */
export function hashCitedText(text: string): string {
  const normalized = normalizeCitedText(text);
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    // The 32-bit FNV prime, as shifts, so this stays in integer range.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash.toString(36);
}

/** Build the attrs for a citation about to be attached to `text`. */
export function citationAttrs(ref: string, text: string): CitationAttrs {
  return { ref, h: hashCitedText(text) };
}

/** True when `text` still hashes to what the mark recorded. */
export function isCitationIntact(attrs: CitationAttrs, text: string): boolean {
  return hashCitedText(text) === attrs.h;
}

// ─── Reading a document ─────────────────────────────────────────────────────

/** The subset of a ProseMirror node this module reads. Structural, not a PM import. */
interface DocNode {
  type?: string;
  text?: string;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: DocNode[];
}

/** The citation mark on a node, or null. */
function citationOf(node: DocNode): (CitationAttrs & { v: string | null }) | null {
  const marks = node.marks;
  if (!marks) return null;
  for (const mark of marks) {
    if (mark.type !== CITATION_MARK) continue;
    const ref = mark.attrs?.ref;
    const h = mark.attrs?.h;
    const v = mark.attrs?.v;
    if (typeof ref === 'string' && ref.length > 0 && typeof h === 'string') {
      return { ref, h, v: typeof v === 'string' && v.length > 0 ? v : null };
    }
  }
  return null;
}

/**
 * Every citation in the document, with the text it currently covers.
 *
 * ADJACENCY MATTERS. ProseMirror stores marks per text node, and a node splits
 * whenever any OTHER mark starts or stops. So a single cited sentence with one
 * bold word inside it is three text nodes carrying the same citation. Treating
 * each node as its own citation would hash a fragment, and every such sentence
 * would report stale the moment it was written. Consecutive siblings sharing the
 * same `ref` and `h` are therefore joined before hashing.
 *
 * One pass, O(nodes + cited characters). Never throws on a malformed tree; an
 * unreadable branch simply yields nothing.
 */
export function readCitationSpans(doc: unknown): CitationSpan[] {
  const spans: CitationSpan[] = [];

  const visit = (node: DocNode): void => {
    const children = node.content;
    if (!Array.isArray(children)) return;

    // Buffer of consecutive same-citation text siblings, flushed on any break.
    let openRef: (CitationAttrs & { v: string | null }) | null = null;
    let buffer: string[] = [];

    const flush = (): void => {
      if (!openRef) return;
      const text = normalizeCitedText(buffer.join(''));
      spans.push({ ...openRef, text, intact: hashCitedText(text) === openRef.h });
      openRef = null;
      buffer = [];
    };

    for (const child of children) {
      if (!child || typeof child !== 'object') {
        flush();
        continue;
      }
      const citation = typeof child.text === 'string' ? citationOf(child) : null;
      if (citation) {
        // Same citation continuing across a mark boundary: keep accumulating.
        if (
          openRef &&
          openRef.ref === citation.ref &&
          openRef.h === citation.h &&
          openRef.v === citation.v
        ) {
          buffer.push(child.text ?? '');
        } else {
          flush();
          openRef = citation;
          buffer = [child.text ?? ''];
        }
      } else {
        flush();
      }
      // Descend regardless: a citation never spans a block boundary, so nesting
      // is independent of the adjacency run being accumulated here.
      if (Array.isArray(child.content)) visit(child);
    }
    flush();
  };

  if (doc && typeof doc === 'object') visit(doc as DocNode);
  return spans;
}

/**
 * Integrity summary for a document. Derived, never stored.
 *
 * `total` counts SPANS, which is why the generated `citation_refs` column in
 * Postgres must not be read as a count: it holds duplicates by construction and
 * exists only to answer containment.
 */
export function citationIntegrity(doc: unknown): CitationIntegrity {
  const spans = readCitationSpans(doc);
  const staleRefs = new Set<string>();
  let intact = 0;
  for (const span of spans) {
    if (span.intact) intact += 1;
    else staleRefs.add(span.ref);
  }
  return {
    total: spans.length,
    intact,
    stale: spans.length - intact,
    staleRefs: [...staleRefs],
  };
}

/** Distinct evidence refs a document cites, stale ones included. */
export function citedRefs(doc: unknown): string[] {
  return [...new Set(readCitationSpans(doc).map((span) => span.ref))];
}
