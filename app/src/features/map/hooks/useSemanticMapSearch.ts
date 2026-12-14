import { useEffect, useRef, useState } from 'react';
import { intelligenceApi } from '@api/domains/intelligence';
import {
  buildSemanticMapSearchRequest,
  IDLE_SEMANTIC_SEARCH_STATE,
  isSemanticQueryEligible,
  normalizeSemanticQuery,
  parseSemanticMapMatches,
  SEMANTIC_SEARCH_DEBOUNCE_MS,
  toSemanticMatchMap,
  type DiscoveryViewportBounds,
  type SemanticMapSearchState,
} from '../utils/semanticMapSearch';

export type ViewportBoundsReader = () => DiscoveryViewportBounds | null;

export type UseSemanticMapSearchOptions = {
  /**
   * Reads the live map window at CALL time rather than on every camera move.
   * A ref, deliberately: the search fires once the query settles, so it needs
   * one bbox reading, and subscribing to `move` would re-render the whole
   * shell at animation rate for a value nothing renders.
   */
  boundsRef?: { current: ViewportBoundsReader | null };
  /** Escape hatch for surfaces that must stay purely client-side (tests, hero). */
  enabled?: boolean;
};

/**
 * Debounced intent search over org descriptions.
 *
 * NEVER throws and never leaves search dead. Every failure path (ineligible
 * query, transport error, unparseable payload) resolves to a state the model
 * reads as "no semantic layer", and the model then filters by substring exactly
 * as it did before this existed. See `../utils/semanticMapSearch`.
 */
export function useSemanticMapSearch(
  query: string,
  options: UseSemanticMapSearchOptions = {},
): SemanticMapSearchState {
  const { boundsRef, enabled = true } = options;
  const [state, setState] = useState<SemanticMapSearchState>(IDLE_SEMANTIC_SEARCH_STATE);

  // Guards an out-of-order response: a slow "food" must not overwrite a fast
  // "food bank" typed after it.
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const trimmed = normalizeSemanticQuery(query);

    if (!enabled || !isSemanticQueryEligible(trimmed)) {
      requestSeqRef.current += 1;
      setState(IDLE_SEMANTIC_SEARCH_STATE);
      return undefined;
    }

    const seq = ++requestSeqRef.current;
    setState((current) =>
      current.status === 'loading' && current.query === trimmed
        ? current
        : { status: 'loading', query: trimmed, matches: current.matches },
    );

    const timer = setTimeout(() => {
      const bounds = boundsRef?.current?.() ?? null;
      // `@api` resolves with { data, error } and never rejects, so the error
      // has to be destructured; an awaited call alone reports false success.
      void intelligenceApi
        .semanticSearch(buildSemanticMapSearchRequest(trimmed, bounds))
        .then(({ data, error }) => {
          if (seq !== requestSeqRef.current) return;
          if (error) {
            setState({ status: 'failed', query: trimmed, matches: new Map() });
            return;
          }
          const matches = toSemanticMatchMap(parseSemanticMapMatches(data));
          setState({ status: 'ready', query: trimmed, matches });
        })
        .catch(() => {
          // Defensive: a transport that rejects rather than resolving must
          // still land on the substring fallback, not on an unhandled promise.
          if (seq !== requestSeqRef.current) return;
          setState({ status: 'failed', query: trimmed, matches: new Map() });
        });
    }, SEMANTIC_SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [boundsRef, enabled, query]);

  return state;
}
