/**
 * Threshold-aware chart labels (zero-bubble-overrun engine, layer 2). A capsule under 34% of
 * its track is too narrow for its amount, so the amount sits on the track just past the
 * capsule's right edge. When that edge is near the track's end, the amount sits just before
 * the capsule's start instead, so it never clips against the track.
 */
import type { CSSProperties } from 'react';

/** Capsules narrower than this share of the track carry their label outside. */
export const NARROW_BAR_PCT = 34;
/** Past this end point there is no room on the right for an outside label. */
const RIGHT_ROOM_LIMIT_PCT = 72;

export type OutsideBarPlacement = {
  readonly side: 'right' | 'left';
  readonly style: CSSProperties;
};

/** Where a narrow capsule's label goes on its track, or null when it fits inside. */
export function outsideBarLabel(startPct: number, widthPct: number): OutsideBarPlacement | null {
  if (!(widthPct < NARROW_BAR_PCT)) return null;
  const start = Math.max(0, Math.min(100, startPct));
  const end = Math.max(start, Math.min(100, start + Math.max(0, widthPct)));
  if (end <= RIGHT_ROOM_LIMIT_PCT || start < 100 - end) {
    return { side: 'right', style: { left: `calc(${end.toFixed(2)}% + 6px)` } };
  }
  return { side: 'left', style: { right: `calc(${(100 - start).toFixed(2)}% + 6px)` } };
}
