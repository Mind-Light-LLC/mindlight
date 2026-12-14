/**
 * Overlay runtime: the process-wide state every `Modal` shares.
 *
 * Three things have to be global rather than per-component, because getting
 * them wrong is what produced the "the whole page is frozen" reports:
 *
 * 1. **The open-overlay stack.** Escape must close the TOPMOST overlay only.
 *    Every open dialog listens on `document`, so without a stack all of them
 *    close at once and an inner dialog tears down its parent.
 * 2. **A reference-counted body scroll lock.** The naive per-modal
 *    save/restore leaks: if an outer modal closes while an inner one is still
 *    open, the outer restores `overflow: ''` and the inner then restores the
 *    `'hidden'` it captured, leaving the page permanently unscrollable. That
 *    reads to a user as a frozen page.
 * 3. **A single source for layering.** Callers pick a rung by name; the number
 *    comes from `zIndex` in the design tokens.
 */

import { zIndex } from '@styles/tokens';

// ── Layering ────────────────────────────────────────────────────────────────

/** The named rungs an overlay may occupy. No caller supplies a raw number. */
export type ModalLayer = 'modal' | 'workspaceWindow' | 'workspaceDialog';

const LAYER_VALUE: Record<ModalLayer, number> = {
  modal: zIndex.modal,
  workspaceWindow: zIndex.workspaceWindow,
  workspaceDialog: zIndex.workspaceDialog,
};

/**
 * Resolve the z-index for an overlay at `depth` nesting levels.
 *
 * Depth 0 sits on its declared rung. Every nested overlay is promoted to
 * `workspaceDialog` and then stepped by 100 so a third-level dialog still
 * outranks the second. The steps stay well below `toast` (50000).
 */
export function resolveLayerZIndex(layer: ModalLayer, depth: number): number {
  if (depth <= 0) return LAYER_VALUE[layer];
  const base = Math.max(LAYER_VALUE[layer], LAYER_VALUE.workspaceDialog);
  return base + (depth - 1) * 100;
}

// ── Open-overlay stack ──────────────────────────────────────────────────────

/**
 * Ordered by NESTING DEPTH, not by registration order.
 *
 * React runs a child's effects before its parent's, so a nested dialog
 * registers itself first. Ordering the stack by mount order would therefore
 * make the PARENT the topmost overlay and hand it Escape, which is precisely
 * the bug: pressing Escape in a share dialog tore down the profile sheet
 * underneath it. Depth is the only ordering that matches what the user sees.
 */
let openStack: Array<{ id: string; depth: number }> = [];

export function pushOverlay(id: string, depth = 0): void {
  if (openStack.some((entry) => entry.id === id)) return;
  openStack.push({ id, depth });
}

export function popOverlay(id: string): void {
  openStack = openStack.filter((entry) => entry.id !== id);
}

/** True when `id` is the frontmost open overlay, i.e. the one Escape owns. */
export function isTopOverlay(id: string): boolean {
  if (openStack.length === 0) return false;
  let top = openStack[0];
  for (const entry of openStack) {
    // `>=` so that among siblings at equal depth the most recently registered
    // one wins, which is the one rendered last and therefore painted on top.
    if (entry.depth >= top.depth) top = entry;
  }
  return top.id === id;
}

export function openOverlayCount(): number {
  return openStack.length;
}

// ── Reference-counted body scroll lock ──────────────────────────────────────

let lockCount = 0;
let restoreOverflow: string | null = null;

export function acquireScrollLock(): void {
  if (typeof document === 'undefined') return;
  if (lockCount === 0) {
    restoreOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
}

export function releaseScrollLock(): void {
  if (typeof document === 'undefined') return;
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount === 0) {
    document.body.style.overflow = restoreOverflow ?? '';
    restoreOverflow = null;
  }
}

/** Test-only: drop all global overlay state between cases. */
export function resetOverlayRuntime(): void {
  openStack = [];
  lockCount = 0;
  restoreOverflow = null;
  if (typeof document !== 'undefined') document.body.style.overflow = '';
}

// ── Focus ───────────────────────────────────────────────────────────────────

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function focusableWithin(root: HTMLElement): HTMLElement[] {
  // Deliberately layout-free: `offsetParent` is always null in jsdom, and an
  // element hidden by an ancestor's overflow is still tabbable in a browser.
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true',
  );
}
