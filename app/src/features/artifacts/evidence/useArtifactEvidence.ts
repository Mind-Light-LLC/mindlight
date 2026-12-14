/**
 * @module features/artifacts/evidence/useArtifactEvidence
 *
 * The seam between the async resolver and the synchronous trust plugin.
 *
 * Watches the citations in the document, resolves the refs it has not already
 * resolved, and pushes the results into the plugin. The plugin never awaits
 * anything; this hook owns all the waiting.
 *
 * COST CONTROL, which is the whole reason this is a hook and not a call inside
 * the plugin:
 *
 *   - It reacts to the SET OF REFS, not to the document. Typing inside a cited
 *     sentence changes the document on every keystroke and changes the ref set
 *     never, so a long editing session performs zero extra fetches.
 *   - Refs already resolved are not re-fetched. Only genuinely new ones go out.
 *   - A stale response is discarded. Switching workspaces or deleting citations
 *     mid-flight must not push evidence belonging to the previous state.
 *
 * WHAT IT DELIBERATELY DOES NOT DO: refresh on a timer. Evidence drift is real
 * but polling every artifact every minute is a cost with no event behind it. A
 * document re-resolves when it is opened and when its citations change, which
 * is when the answer can actually differ for the reader.
 */

import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { evidenceApi, type EvidenceRecord } from '@api';
import { citationTrustState, setResolvedEvidence } from '../citations/citationTrustPlugin';

/** What the hook reports about its own progress. */
export interface ArtifactEvidenceStatus {
  /** True while a resolve is in flight. */
  resolving: boolean;
  /** How many distinct refs have been resolved so far. */
  resolvedCount: number;
}

/** Distinct citation refs currently in the document, sorted for stable comparison. */
function currentRefs(editor: Editor | null): string[] {
  if (!editor) return [];
  const state = citationTrustState(editor.state);
  if (!state) return [];
  return [...new Set(state.ranges.map((range) => range.ref))].sort();
}

/**
 * Resolve the document's citations and keep the trust plugin fed.
 *
 * @param editor      the artifact editor, or null before it mounts.
 * @param nonprofitId the workspace whose evidence may be read. Changing it
 *                    clears the cache: records from another org must never
 *                    survive a switch.
 */
export function useArtifactEvidence(
  editor: Editor | null,
  nonprofitId: string | null,
): ArtifactEvidenceStatus {
  const [status, setStatus] = useState<ArtifactEvidenceStatus>({
    resolving: false,
    resolvedCount: 0,
  });

  /** Everything resolved so far for the CURRENT workspace. */
  const cache = useRef(new Map<string, EvidenceRecord>());
  /** The workspace the cache belongs to, so a switch can invalidate it. */
  const cacheOrg = useRef<string | null>(null);
  /** Serial number, so an out-of-order response can be discarded. */
  const generation = useRef(0);
  /** Last ref set we acted on, joined, to avoid work when nothing changed. */
  const lastRefKey = useRef('');

  useEffect(() => {
    if (!editor || !nonprofitId) return undefined;

    if (cacheOrg.current !== nonprofitId) {
      cache.current = new Map();
      cacheOrg.current = nonprofitId;
      lastRefKey.current = '';
      setStatus({ resolving: false, resolvedCount: 0 });
    }

    let cancelled = false;

    const sync = async (): Promise<void> => {
      const refs = currentRefs(editor);
      const refKey = refs.join('|');
      if (refKey === lastRefKey.current) return;
      lastRefKey.current = refKey;

      const missing = refs.filter((ref) => !cache.current.has(ref));
      if (missing.length === 0) {
        // The set changed only by removal. Push the trimmed view so a deleted
        // citation stops being counted.
        editor.view.dispatch(setResolvedEvidence(editor.state.tr, new Map(cache.current)));
        return;
      }

      const mine = ++generation.current;
      setStatus((prev) => ({ ...prev, resolving: true }));
      const resolved = await evidenceApi.resolve(nonprofitId, missing);
      // Discard if the editor went away, the effect was torn down, or a later
      // resolve already answered. Pushing here would overwrite fresher state.
      if (cancelled || mine !== generation.current || editor.isDestroyed) return;

      for (const [ref, record] of resolved) cache.current.set(ref, record);
      editor.view.dispatch(setResolvedEvidence(editor.state.tr, new Map(cache.current)));
      setStatus({ resolving: false, resolvedCount: cache.current.size });
    };

    void sync();
    // `transaction` fires constantly; `sync` exits on the first line unless the
    // ref set actually changed, so this is a string compare per keystroke.
    const onTransaction = (): void => {
      void sync();
    };
    editor.on('transaction', onTransaction);

    return () => {
      cancelled = true;
      editor.off('transaction', onTransaction);
    };
  }, [editor, nonprofitId]);

  return status;
}
