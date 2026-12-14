/**
 * Dev-only tripwire for click-opened layers (dropdowns, popovers, menus) that
 * escape the viewport, like the account menu that opened off-screen from the
 * SceneChrome top-right. After any click, newly visible positioned layers are
 * measured; any that overflow horizontally (or start above the viewport) get a
 * `[ui-guard]` console warning naming the element. Prod builds strip all of it
 * behind the import.meta.env.DEV gate.
 */

export interface LayerOverflow {
  el: Element;
  rect: DOMRectReadOnly;
  problem: string;
}

const MIN_LAYER_SIZE = 96;

/** Pure scan: visible absolute/fixed layers whose box exits the viewport. */
export function findViewportOverflows(
  root: ParentNode,
  viewportWidth: number,
  _viewportHeight: number,
): LayerOverflow[] {
  const offenders: LayerOverflow[] = [];
  for (const el of root.querySelectorAll('*')) {
    const style = getComputedStyle(el);
    if (style.position !== 'absolute' && style.position !== 'fixed') continue;
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < MIN_LAYER_SIZE || rect.height < MIN_LAYER_SIZE) continue;
    // Horizontal overflow and above-viewport are always bugs for a click-down
    // layer; below-viewport is left alone (pages legitimately scroll).
    const problems: string[] = [];
    if (rect.right > viewportWidth + 1)
      problems.push(`right edge ${Math.round(rect.right)} > viewport ${viewportWidth}`);
    if (rect.left < -1) problems.push(`left edge ${Math.round(rect.left)} < 0`);
    if (rect.top < -1) problems.push(`top edge ${Math.round(rect.top)} < 0`);
    if (problems.length) offenders.push({ el, rect, problem: problems.join('; ') });
  }
  return offenders;
}

const warned = new WeakSet<Element>();
let installed = false;

/** Idempotent; call from the workspace shell. No-op outside dev builds. */
export function installDevLayerViewportGuard(): void {
  if (!import.meta.env.DEV || installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'click',
    () => {
      // Let the opening animation land before measuring.
      window.setTimeout(() => {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;
        for (const { el, problem } of findViewportOverflows(
          document,
          window.innerWidth,
          window.innerHeight,
        )) {
          if (warned.has(el)) continue;
          warned.add(el);
          console.warn('[ui-guard] click-opened layer overflows the viewport:', problem, el);
        }
      }, 400);
    },
    { capture: true, passive: true },
  );
}
