import type mapboxgl from 'mapbox-gl';

/**
 * Keep the Mapbox canvas the size of the element it lives in.
 *
 * Mapbox's own `trackResize` listens to `window.resize` and nothing else, so it
 * only sees the box change when the WINDOW changes. That is not the only way a
 * map gets resized. In the workspace the globe sits in a grid column
 * (`minmax(0, 1fr)` beside the places list), so it also resizes when the rail
 * collapses, a panel opens, or the grid reflows, and none of those fire a window
 * event. The canvas then keeps its old width while the container grows, and the
 * shell's near-black backdrop shows through the difference as a bar down the
 * side of the map.
 *
 * Observed live 2026-08-05 in the Giving Map workspace: the container went from
 * 879px to 1239px with the canvas stranded at 879px, a 360px strip that never
 * resolved on its own. Dispatching a synthetic `window.resize` cleared it
 * instantly, which is what identified the listener as the gap.
 *
 * ## Why the resize waits for the box to settle instead of running per frame
 *
 * `map.resize()` reallocates the WebGL drawing buffer, and that buffer is not
 * preserved, so the canvas is blank for the frame between the reallocation and
 * Mapbox's next paint. One of those is invisible. Twenty in a row is a strobe.
 *
 * Twenty in a row is what the workspace produced. The dashboard rail
 * (`.railDock` in `sceneChrome.module.css`) animates `flex-basis` and `width`
 * from 76px to 216px over 340ms every time the pointer crosses it, and the map
 * column is downstream of that flex. The observer fired once per animation
 * frame, each callback reallocated the buffer, and the globe flickered for the
 * length of the animation. Reported 2026-08-06 as "the map always flickers as
 * we open the side menu".
 *
 * So the observer now only restarts a settle timer, and the resize happens once
 * the box has held still for `settleMs`. An animated resize costs ONE buffer
 * reallocation instead of one per frame.
 *
 * The window that opens (the canvas holding its old size while the container is
 * still growing) is closed in CSS rather than here: `.canvasHost
 * :global(.mapboxgl-canvas)` in `DiscoveryMap.module.css` pins the canvas to
 * 100% of its host, so a mid-animation mismatch scales the last painted frame
 * instead of exposing the backdrop behind it. Both halves are required. Either
 * one alone trades the strobe for the strip, or the strip for the strobe.
 *
 * `schedule` / `cancel` / `setTimer` / `clearTimer` are injectable so this is
 * testable without real frames or real time. The browser pane delivers no
 * frames while hidden, which makes ResizeObserver and rAF behavior unverifiable
 * there; the unit test is the instrument for this file.
 */
export interface MapContainerResizeOptions {
  schedule?: (cb: () => void) => number;
  cancel?: (id: number) => void;
  setTimer?: (cb: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
  settleMs?: number;
}

/**
 * How long the box must hold still before the canvas is resized.
 *
 * Has to clear the gap between animation frames so consecutive frames of one
 * animation coalesce, and stay short enough that the settle is not read as lag.
 * 90ms survives a stutter down to ~11fps before it lets an extra resize
 * through, and an extra resize is one flash rather than a regression.
 */
export const MAP_RESIZE_SETTLE_MS = 90;

export function attachMapContainerResize(
  container: HTMLElement,
  getMap: () => mapboxgl.Map | null,
  options: MapContainerResizeOptions = {},
): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};

  const schedule = options.schedule ?? ((cb: () => void) => requestAnimationFrame(cb));
  const cancel = options.cancel ?? ((id: number) => cancelAnimationFrame(id));
  const setTimer = options.setTimer ?? ((cb: () => void, ms: number) => window.setTimeout(cb, ms));
  const clearTimer = options.clearTimer ?? ((id: number) => window.clearTimeout(id));
  const settleMs = options.settleMs ?? MAP_RESIZE_SETTLE_MS;

  let frame: number | null = null;
  let timer: number | null = null;

  const observer = new ResizeObserver(() => {
    /*
     * Restart the settle window on every entry. A drag emits one per pointer
     * move and an animation one per frame; both collapse to a single resize
     * once the box stops moving.
     */
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      /*
       * Still hop a frame before touching the map. Resizing synchronously
       * inside observer-adjacent work mutates the observed box, which
       * re-triggers the observer ("ResizeObserver loop completed with
       * undelivered notifications").
       */
      if (frame !== null) cancel(frame);
      frame = schedule(() => {
        frame = null;
        getMap()?.resize();
      });
    }, settleMs);
  });

  observer.observe(container);

  return () => {
    if (timer !== null) clearTimer(timer);
    if (frame !== null) cancel(frame);
    observer.disconnect();
  };
}
