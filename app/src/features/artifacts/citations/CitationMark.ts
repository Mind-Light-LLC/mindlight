/**
 * @module features/artifacts/citations/CitationMark
 *
 * The TipTap mark that attaches evidence to a range of text.
 *
 * Storage is two attributes and nothing else: `ref` (the evidence row) and `h`
 * (a hash of the text the citation covered when it was attached). Everything
 * else a reader sees, including whether the citation is still intact, is derived
 * from those two plus the current document. See `citationMarks.ts` for why.
 *
 * THE ONE OPTION THIS ALL RESTS ON: `inclusive: false`.
 *
 * TipTap marks are inclusive by default, which means typing at the boundary of a
 * marked range EXTENDS the mark. For bold that is what you want. For a citation
 * it is a correctness failure: a person types a new sentence immediately after a
 * cited one, and the new sentence is silently marked as backed by evidence it
 * was never checked against. The hash would then be recomputed over both, and
 * the whole document would go stale rather than the trust signal being wrong,
 * but the failure is still real. `inclusive: false` means new typing at either
 * edge is plain text, which is the honest default.
 *
 * `keepOnSplit: false` for the same reason. Press Enter inside a cited sentence
 * and the second half becomes uncited text rather than a fragment claiming the
 * original citation. The first half keeps the mark and goes stale, correctly:
 * the sentence that was cited no longer exists.
 *
 * Note both failure directions here are toward "not verified", never toward
 * falsely verified. That bias is deliberate and is the property to preserve if
 * this file is ever changed.
 */

import { Mark, mergeAttributes } from '@tiptap/core';
import { CITATION_MARK, hashCitedText } from './citationMarks';
import {
  canReseal,
  isValidAttribution,
  type ResealAttribution,
} from '../evidence/citationGovernance';
import type { CitationVerdict } from '../evidence/evidenceVerdict';

/** The DOM attributes the mark round-trips through. */
const REF_ATTR = 'data-citation-ref';
const HASH_ATTR = 'data-citation-h';
const VALUE_ATTR = 'data-citation-v';

export interface CitationMarkOptions {
  /** Extra attributes merged onto the rendered span. */
  HTMLAttributes: Record<string, unknown>;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    citation: {
      /**
       * Attach a citation to the current selection, sealing it with a hash of
       * the selected text. A collapsed selection is a no-op: a citation with no
       * text would hash the empty string and read as intact forever.
       */
      setCitation: (attributes: { ref: string; valueHash?: string | null }) => ReturnType;
      /** Remove the citation from the selection. */
      unsetCitation: () => ReturnType;
      /**
       * Re-seal the citation at the selection against current text and current
       * evidence, turning its verdict into `traceable`.
       *
       * GOVERNED. It refuses unless `canReseal(verdict)` allows it, and unless
       * an attribution is supplied. The caller passes the verdict and the
       * current evidence value hash, both of which come from resolved evidence,
       * so this command cannot be driven from the document alone. That is
       * deliberate: a re-seal reachable without resolution would be a button
       * that clears warnings, which is the failure this is designed against.
       */
      resealCitation: (args: {
        verdict: CitationVerdict;
        valueHash: string | null;
        attribution: ResealAttribution;
      }) => ReturnType;
    };
  }
}

export const CitationMark = Mark.create<CitationMarkOptions>({
  name: CITATION_MARK,

  // See the header. These two lines are the trust model.
  inclusive: false,
  keepOnSplit: false,

  addOptions() {
    return { HTMLAttributes: {} };
  },

  addAttributes() {
    return {
      ref: {
        default: null,
        parseHTML: (element) => element.getAttribute(REF_ATTR),
        renderHTML: (attributes) =>
          attributes.ref ? { [REF_ATTR]: attributes.ref as string } : {},
      },
      h: {
        default: null,
        parseHTML: (element) => element.getAttribute(HASH_ATTR),
        renderHTML: (attributes) => (attributes.h ? { [HASH_ATTR]: attributes.h as string } : {}),
      },
      /**
       * Hash of the EVIDENCE VALUE when the citation was attached. Optional,
       * and its absence is meaningful rather than neutral.
       *
       * `h` catches a person editing the sentence. It cannot catch the other
       * direction: somebody corrects an outcome from 412 to 407 in the
       * workspace, the document still reads 412, and the text hash still
       * matches. Two independent failures; `v` covers the second.
       *
       * A citation sealed before this existed has no `v`, and the verdict layer
       * reports that as `unsealed` rather than as traceable. Defaulting it to
       * "fine" would be exactly the false green this whole feature avoids.
       */
      v: {
        default: null,
        parseHTML: (element) => element.getAttribute(VALUE_ATTR),
        renderHTML: (attributes) => (attributes.v ? { [VALUE_ATTR]: attributes.v as string } : {}),
      },
    };
  },

  parseHTML() {
    // Only a span that actually carries a ref is a citation. A bare span, or one
    // pasted from elsewhere with no ref, must not become an empty citation that
    // renders as a trust signal backed by nothing.
    return [{ tag: `span[${REF_ATTR}]` }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { class: 'ml-citation' }),
      0,
    ];
  },

  addCommands() {
    return {
      setCitation:
        (attributes) =>
        ({ state, chain }) => {
          const { from, to, empty } = state.selection;
          // Nothing selected: refuse rather than seal an empty range.
          if (empty || !attributes.ref) return false;
          // Seal against what is actually selected, read from the document
          // rather than from anything the caller passed, so the hash can never
          // describe text other than the text being marked.
          const text = state.doc.textBetween(from, to, ' ');
          if (text.trim().length === 0) return false;
          return chain()
            .setMark(this.name, {
              ref: attributes.ref,
              h: hashCitedText(text),
              // Supplied by the caller from a RESOLVED evidence record. Not
              // computed here on purpose: this module must not learn how to
              // read the database, and a value the editor invented would seal
              // a claim against itself.
              v: attributes.valueHash ?? null,
            })
            .run();
        },

      unsetCitation:
        () =>
        ({ chain }) =>
          chain().unsetMark(this.name).run(),

      resealCitation:
        ({ verdict, valueHash, attribution }) =>
        ({ state, chain }) => {
          // Two refusals before anything is written. Both return false rather
          // than throwing, so a UI can present the reason from `canReseal`.
          if (!canReseal(verdict).allowed) return false;
          if (!isValidAttribution(attribution)) return false;

          const { from, to } = state.selection;

          // The existing mark supplies the ref. A re-seal never changes WHAT is
          // cited, only re-attests the existing citation; letting the caller
          // pass a ref would make this a silent re-point.
          //
          // Read off the NODE at `from`, not off `$from.marks()`. The latter
          // reports the marks that would apply to text typed at that position,
          // and because this mark is `inclusive: false` it is excluded at the
          // left boundary, so a selection starting exactly at the citation
          // would find nothing.
          let ref: string | null = null;
          state.doc.nodesBetween(from, to, (node) => {
            if (ref !== null || !node.isText) return true;
            const mark = node.marks.find((m) => m.type.name === this.name);
            const value = mark?.attrs.ref;
            if (typeof value === 'string' && value.length > 0) ref = value;
            return true;
          });
          if (ref === null) return false;
          const text = state.doc.textBetween(from, to, ' ');
          if (text.trim().length === 0) return false;

          return chain()
            .setMark(this.name, { ref, h: hashCitedText(text), v: valueHash })
            .run();
        },
    };
  },
});
