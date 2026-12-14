import { useEffect } from 'react';

/**
 * Set on the document while a rail or Phil-sheet overlay is on screen (such as
 * the account menu at the foot of the rail or Phil's thread-history modal). Both
 * cover the foot of the page where the Phil bar floats, and the rail's own layer
 * (z-index 30) sits under the bar's (90), so the bar reads this attribute in
 * `pillBar.module.css` and steps back under them instead.
 *
 * Mirrors `claimWorkspaceFoot` (src/features/widgets/grid/gridHooks.ts): claims are
 * counted, so two overlays open at once give the document back in either order.
 */
const RAIL_OVERLAY_ATTRIBUTE = 'data-ml-rail-overlay';
let railOverlayClaims = 0;

/** Marks the document while a rail overlay is open. Returns the release, safe to call twice. */
export function claimRailOverlay(): () => void {
  const root = document.documentElement;
  railOverlayClaims += 1;
  root.setAttribute(RAIL_OVERLAY_ATTRIBUTE, 'true');
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    railOverlayClaims -= 1;
    if (railOverlayClaims === 0) root.removeAttribute(RAIL_OVERLAY_ATTRIBUTE);
  };
}

/** Holds a rail overlay claim for exactly as long as `open` is true. */
export function useRailOverlayClaim(open: boolean): void {
  useEffect(() => (open ? claimRailOverlay() : undefined), [open]);
}
