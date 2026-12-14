/**
 * @module features/artifacts/citations/citationTrustPlugin
 *
 * The trust view: an inline decoration over every citation saying whether it is
 * still backed by the evidence it was attached to.
 *
 * WHY A DECORATION AND NOT A CLASS ON THE MARK.
 *
 * The mark stores `ref` and `h`. Whether a citation is INTACT is derived by
 * comparing `h` to a hash of the text it currently covers, so it is a property
 * of the document, not of the mark. Rendering it from the mark would mean
 * writing the verdict into the document, which is the stored-derived-state
 * mistake this whole design avoids: the flag and the text could then disagree.
 * A decoration is a view concern layered over an unchanged document, which is
 * exactly what this is.
 *
 * COST. The plugin recomputes ONLY on transactions that changed the document
 * (`tr.docChanged`). Selection moves, focus, and every other transaction reuse
 * the previous decoration set, so moving the caret through a long report costs
 * nothing. When it does recompute, it hashes cited text only, never the whole
 * document.
 *
 * Toggling the view off returns an empty set rather than unmounting the plugin,
 * so turning it back on does not re-parse anything.
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { readCitationRanges, type CitationRange } from './citationRanges';
import {
  assessCitation,
  type CitationAssessment,
  type CitationVerdict,
  type SealedCitationAttrs,
} from '../evidence/evidenceVerdict';
import type { EvidenceRecord } from '@api';

export const citationTrustPluginKey = new PluginKey<CitationTrustState>('citationTrust');

/**
 * Class per verdict. Exported so tests assert the contract rather than a string
 * literal repeated in the stylesheet and the plugin.
 *
 * `unsealed` deliberately gets its OWN class rather than sharing with
 * `traceable`. It is the state that most wants to be quietly treated as fine,
 * and giving it the verified treatment would be the false green this whole
 * feature exists to prevent.
 */
export const TRUST_CLASS: Readonly<Record<CitationVerdict, string>> = {
  traceable: 'ml-citation--traceable',
  edited: 'ml-citation--edited',
  'evidence-changed': 'ml-citation--evidence-changed',
  unresolved: 'ml-citation--unresolved',
  unsealed: 'ml-citation--unsealed',
};

/** Hover copy per verdict. Plain language; says what happened, accuses nobody. */
const TRUST_TITLE: Readonly<Record<CitationVerdict, string>> = {
  traceable: 'Traces to your data, and neither the sentence nor the data has changed',
  edited: 'This sentence was edited after it was cited, so the trace no longer holds',
  'evidence-changed': 'Your data changed after this was written, so the figure may be out of date',
  unresolved: 'This points at a record that is no longer in your workspace',
  unsealed: 'Cited before value checking, so the data behind it has not been re-checked',
};

export interface CitationTrustState {
  /** Whether the trust view is currently shown. */
  enabled: boolean;
  decorations: DecorationSet;
  /** Ranges from the last recompute, so consumers can render a summary. */
  ranges: CitationRange[];
  /**
   * Resolved evidence, keyed by ref, as last pushed in.
   *
   * Resolution is asynchronous and the plugin must stay synchronous, so the app
   * resolves and pushes results in through `setResolvedEvidence`. Until it does,
   * this is empty and every citation assesses as `unresolved`, which is the
   * correct thing to say before anything has been checked. It must NOT default
   * to traceable while a fetch is in flight.
   */
  records: ReadonlyMap<string, EvidenceRecord>;
  /** Per-citation verdicts, aligned to `ranges` by index. */
  assessments: CitationAssessment[];
}

/** Transaction meta: flip the view, push resolved evidence, or both. */
interface TrustMeta {
  enabled?: boolean;
  records?: ReadonlyMap<string, EvidenceRecord>;
}

function build(
  state: EditorState,
  enabled: boolean,
  records: ReadonlyMap<string, EvidenceRecord>,
): CitationTrustState {
  const ranges = readCitationRanges(state.doc);
  const assessments = ranges.map((range) =>
    assessCitation(
      // `CitationRange` carries ref, h and v, which is exactly the sealed shape.
      { ref: range.ref, h: range.h, v: range.v ?? null } satisfies SealedCitationAttrs,
      range.text,
      records.get(range.ref) ?? null,
    ),
  );

  if (!enabled) {
    return { enabled, decorations: DecorationSet.empty, ranges, records, assessments };
  }

  const decorations = ranges.map((range, index) => {
    const verdict = assessments[index].verdict;
    return Decoration.inline(range.from, range.to, {
      class: TRUST_CLASS[verdict],
      // Read by tests and by click-through. NOT authority: the verdict is
      // recomputed from the document, never read back off the DOM.
      'data-citation-ref': range.ref,
      'data-citation-verdict': verdict,
      title: TRUST_TITLE[verdict],
    });
  });
  return {
    enabled,
    decorations: DecorationSet.create(state.doc, decorations),
    ranges,
    records,
    assessments,
  };
}

/**
 * Build the trust plugin.
 *
 * @param initiallyEnabled whether the view starts visible.
 */
export function citationTrustPlugin(initiallyEnabled = true): Plugin<CitationTrustState> {
  return new Plugin<CitationTrustState>({
    key: citationTrustPluginKey,
    state: {
      init: (_config, state) => build(state, initiallyEnabled, new Map()),
      apply(tr: Transaction, previous: CitationTrustState, _old, newState): CitationTrustState {
        const meta = tr.getMeta(citationTrustPluginKey) as TrustMeta | undefined;
        // Recompute only when the document changed, the toggle moved, or new
        // evidence arrived. Caret movement, which is most transactions, reuses
        // the previous state object untouched.
        if (!tr.docChanged && !meta) return previous;
        const enabled = meta?.enabled ?? previous.enabled;
        const records = meta?.records ?? previous.records;
        return build(newState, enabled, records);
      },
    },
    props: {
      decorations: (state) => citationTrustPluginKey.getState(state)?.decorations,
    },
  });
}

/** The plugin's current state for an editor state, or null when not installed. */
export function citationTrustState(state: EditorState): CitationTrustState | null {
  return citationTrustPluginKey.getState(state) ?? null;
}

/** A transaction that turns the trust view on or off. */
export function setCitationTrustEnabled(tr: Transaction, enabled: boolean): Transaction {
  return tr.setMeta(citationTrustPluginKey, { enabled } satisfies TrustMeta);
}

/**
 * A transaction carrying freshly resolved evidence into the plugin.
 *
 * This is the seam between an async resolver and a synchronous plugin. The app
 * fetches, then pushes; the plugin never awaits anything.
 */
export function setResolvedEvidence(
  tr: Transaction,
  records: ReadonlyMap<string, EvidenceRecord>,
): Transaction {
  return tr.setMeta(citationTrustPluginKey, { records } satisfies TrustMeta);
}
