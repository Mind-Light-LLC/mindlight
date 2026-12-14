import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { DiscoveryNonprofit } from '../types';
import { isFollowedDiscoveryItem } from '../utils/discoveryPersonaLens';

const EMPTY_MATCHED_IDS: ReadonlySet<string> = new Set<string>();

export interface UseFollowedMarkerHighlightParams {
  /** Map of nonprofit id to mounted inner `.marker` button element. */
  markerElementsRef: MutableRefObject<Map<string, HTMLButtonElement>>;
  /** The canvas feed; matching never reorders or filters it. */
  nonprofits: DiscoveryNonprofit[];
  /** Viewer's followed org ids; undefined (non-funder surfaces) toggles nothing. */
  followedNonprofitIds?: ReadonlySet<string>;
  /** styles.markerFollowed, passed in so the hook stays CSS-module-agnostic. */
  followedClassName: string;
}

/**
 * Followed-org marker ring (funder lens), mirroring the `useMarkerViewportFade`
 * shape and the `.selectedMarker` dual mechanism: classList toggling in place
 * on already-mounted marker elements, plus a returned ref of matched ids so
 * `useDiscoveryIncrementalMarkers` can apply the class at build time for pins
 * that mount later (the `selectedIdRef` pattern).
 *
 * The class is box-shadow only and applied to the inner `.marker` button, so
 * by construction this changes no layout, no collision input, no mount order,
 * and no ranking input. Plain-DOM logic, jsdom-testable without Mapbox.
 */
export function useFollowedMarkerHighlight({
  markerElementsRef,
  nonprofits,
  followedNonprofitIds,
  followedClassName,
}: UseFollowedMarkerHighlightParams): MutableRefObject<ReadonlySet<string>> {
  const matchedIdsRef = useRef<ReadonlySet<string>>(EMPTY_MATCHED_IDS);

  useEffect(() => {
    const followed = followedNonprofitIds;
    let matched: ReadonlySet<string> = EMPTY_MATCHED_IDS;
    if (followed && followed.size > 0) {
      const next = new Set<string>();
      nonprofits.forEach((nonprofit) => {
        if (nonprofit.id && isFollowedDiscoveryItem(nonprofit, followed)) {
          next.add(nonprofit.id);
        }
      });
      if (next.size > 0) matched = next;
    }
    matchedIdsRef.current = matched;

    markerElementsRef.current.forEach((element, id) => {
      if (matched.has(id)) {
        element.classList.add(followedClassName);
      } else {
        element.classList.remove(followedClassName);
      }
    });
  }, [followedClassName, followedNonprofitIds, markerElementsRef, nonprofits]);

  return matchedIdsRef;
}
