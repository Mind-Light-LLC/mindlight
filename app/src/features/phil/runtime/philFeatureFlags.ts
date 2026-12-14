/** Show v2 turn context (memory rows injected, research trace count) in assistant Details. */
export function isPhilContextStripEnabled(): boolean {
  try {
    return import.meta.env?.VITE_PHIL_CONTEXT_STRIP === '1';
  } catch {
    return false;
  }
}

/** Toast after LAM “Apply plan” suggesting org memory follow-up. */
export function isPhilPostLamMemoryHintEnabled(): boolean {
  try {
    return import.meta.env?.VITE_PHIL_POST_LAM_MEMORY_HINT === '1';
  } catch {
    return false;
  }
}

/**
 * Dynamic state-aware quick-start ranker on the Phil dashboard landing surface.
 *
 * When off, the ranker returns a static cold-start fallback identical in count
 * and accent treatment to the legacy four-card array. When on, the ranker reorders
 * based on profile completeness, recent activity, and upcoming deadlines.
 *
 * Env: `VITE_PHIL_QUICKSTART_RANKER=1` to enable.
 */
export function isPhilQuickStartRankerEnabled(): boolean {
  try {
    return import.meta.env?.VITE_PHIL_QUICKSTART_RANKER === '1';
  } catch {
    return false;
  }
}
