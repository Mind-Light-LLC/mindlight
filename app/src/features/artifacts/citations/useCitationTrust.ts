/**
 * @module features/artifacts/citations/useCitationTrust
 *
 * React view of the trust plugin: the counts, and the toggle.
 *
 * Reads the plugin's state rather than re-walking the document, so the summary
 * and the highlighting can never disagree about how many citations there are or
 * which of them are intact. Re-walking here would be a second source of truth
 * for the same question, which is the mistake this whole feature is organized
 * against.
 *
 * Subscribes to the editor's `transaction` event because plugin state lives
 * outside React and changes without a re-render. The counts are recomputed from
 * `ranges`, which the plugin only rebuilds when the document actually changed.
 */

import { useCallback, useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { citationTrustState } from './citationTrustPlugin';
import { emptyVerdictCounts, tallyVerdicts, type VerdictCounts } from '../evidence/evidenceVerdict';

export interface CitationTrustSummary {
  /** Whether the highlighting is currently shown. */
  enabled: boolean;
  /** Total citations in the document. */
  total: number;
  /** Count per verdict. `counts.traceable` is the only "backed" number. */
  counts: VerdictCounts;
  /** Distinct evidence rows cited, stale ones included. */
  refs: string[];
  /** Show or hide the highlighting. */
  setEnabled: (enabled: boolean) => void;
  toggle: () => void;
}

const EMPTY = {
  enabled: false,
  total: 0,
  counts: emptyVerdictCounts(),
  refs: [] as string[],
};

function read(editor: Editor | null): typeof EMPTY {
  if (!editor) return EMPTY;
  const state = citationTrustState(editor.state);
  if (!state) return EMPTY;
  return {
    enabled: state.enabled,
    total: state.assessments.length,
    counts: tallyVerdicts(state.assessments),
    refs: [...new Set(state.ranges.map((range) => range.ref))],
  };
}

/** Trust counts plus the toggle, for an editor that has `CitationTrust` installed. */
export function useCitationTrust(editor: Editor | null): CitationTrustSummary {
  const [summary, setSummary] = useState(() => read(editor));

  useEffect(() => {
    if (!editor) {
      setSummary(EMPTY);
      return undefined;
    }
    const sync = (): void => setSummary(read(editor));
    sync();
    editor.on('transaction', sync);
    return () => {
      editor.off('transaction', sync);
    };
  }, [editor]);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      editor?.commands.setCitationTrust(enabled);
    },
    [editor],
  );

  const toggle = useCallback(() => {
    editor?.commands.toggleCitationTrust();
  }, [editor]);

  return { ...summary, setEnabled, toggle };
}
