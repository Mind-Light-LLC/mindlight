import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MutableRefObject } from 'react';
import type { DiscoveryNonprofit } from '../types';
import { useFollowedMarkerHighlight } from './useFollowedMarkerHighlight';

const FOLLOWED_CLASS = 'markerFollowedTest';

function makeElements(ids: string[]): MutableRefObject<Map<string, HTMLButtonElement>> {
  const map = new Map<string, HTMLButtonElement>();
  ids.forEach((id) => map.set(id, document.createElement('button')));
  return { current: map };
}

function np(partial: Partial<DiscoveryNonprofit> & { id: string }): DiscoveryNonprofit {
  return partial as DiscoveryNonprofit;
}

describe('useFollowedMarkerHighlight', () => {
  const feed: DiscoveryNonprofit[] = [
    np({ id: 'org-1' }),
    np({ id: 'org-2' }),
    np({ id: 'evt-1', profileRouteNonprofitId: 'org-1', mapItemType: 'event' }),
    np({ id: 'camp-1', profileRouteNonprofitId: 'org-1', mapItemType: 'campaign' }),
    np({ id: 'proj-9', profileRouteNonprofitId: 'host-9' }),
  ];

  it('adds the class to mounted followed HQ markers and leaves others alone', () => {
    const elements = makeElements(['org-1', 'org-2', 'proj-9']);
    renderHook(() =>
      useFollowedMarkerHighlight({
        markerElementsRef: elements,
        nonprofits: feed,
        followedNonprofitIds: new Set(['org-1', 'host-9']),
        followedClassName: FOLLOWED_CLASS,
      }),
    );
    expect(elements.current.get('org-1')?.classList.contains(FOLLOWED_CLASS)).toBe(true);
    expect(elements.current.get('proj-9')?.classList.contains(FOLLOWED_CLASS)).toBe(true);
    expect(elements.current.get('org-2')?.classList.contains(FOLLOWED_CLASS)).toBe(false);
  });

  it('removes the class when an id leaves the followed set', () => {
    const elements = makeElements(['org-1', 'org-2']);
    const { rerender } = renderHook(
      ({ followed }: { followed: ReadonlySet<string> }) =>
        useFollowedMarkerHighlight({
          markerElementsRef: elements,
          nonprofits: feed,
          followedNonprofitIds: followed,
          followedClassName: FOLLOWED_CLASS,
        }),
      { initialProps: { followed: new Set(['org-1']) as ReadonlySet<string> } },
    );
    expect(elements.current.get('org-1')?.classList.contains(FOLLOWED_CLASS)).toBe(true);

    rerender({ followed: new Set(['org-2']) });
    expect(elements.current.get('org-1')?.classList.contains(FOLLOWED_CLASS)).toBe(false);
    expect(elements.current.get('org-2')?.classList.contains(FOLLOWED_CLASS)).toBe(true);
  });

  it('never highlights event or campaign items, even when the host org is followed', () => {
    const elements = makeElements(['evt-1', 'camp-1']);
    renderHook(() =>
      useFollowedMarkerHighlight({
        markerElementsRef: elements,
        nonprofits: feed,
        followedNonprofitIds: new Set(['org-1']),
        followedClassName: FOLLOWED_CLASS,
      }),
    );
    expect(elements.current.get('evt-1')?.classList.contains(FOLLOWED_CLASS)).toBe(false);
    expect(elements.current.get('camp-1')?.classList.contains(FOLLOWED_CLASS)).toBe(false);
  });

  it('toggles nothing and returns an empty ref set when followedNonprofitIds is undefined', () => {
    const elements = makeElements(['org-1']);
    elements.current.get('org-1')?.classList.add(FOLLOWED_CLASS);
    const { result } = renderHook(() =>
      useFollowedMarkerHighlight({
        markerElementsRef: elements,
        nonprofits: feed,
        followedNonprofitIds: undefined,
        followedClassName: FOLLOWED_CLASS,
      }),
    );
    // A stale class is cleaned up; nothing new is added.
    expect(elements.current.get('org-1')?.classList.contains(FOLLOWED_CLASS)).toBe(false);
    expect(result.current.current.size).toBe(0);
  });

  it('returns a ref containing exactly the matched marker ids for build-time reads', () => {
    const elements = makeElements(['org-1']);
    const { result } = renderHook(() =>
      useFollowedMarkerHighlight({
        markerElementsRef: elements,
        nonprofits: feed,
        followedNonprofitIds: new Set(['org-1', 'host-9', 'not-on-map']),
        followedClassName: FOLLOWED_CLASS,
      }),
    );
    // Matched ids are feed marker ids (proj-9 matched via its host org id);
    // events, campaigns, and ids absent from the feed never appear.
    expect([...result.current.current].sort()).toEqual(['org-1', 'proj-9']);
  });
});
