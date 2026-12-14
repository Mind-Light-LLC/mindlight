/**
 * Categorical colour for a program, fund, or category.
 *
 * Two rules, both from the dataviz standard, and this repo was breaking both.
 *
 * **1. Categorical identity does not come from a sequential ramp.**
 * `--ml-finance-series-1..6` is one green from #064e3b to #86efac. That is a
 * SEQUENTIAL ramp, correct for magnitude and wrong for identity. Measured with
 * the palette validator on 2026-08-25, using it categorically fails every
 * check, and the one that matters most is the normal-vision floor: the worst
 * adjacent pair separates by ΔE 5.5 against a floor of 15. That is not a
 * colourblindness edge case. Nobody could tell one program from the next.
 *
 * `--ml-chart-cat-1..6` already existed and is six distinct hues in a fixed
 * order. It PASSES all six checks in both themes (worst adjacent ΔE 19.5 light,
 * 19.2 dark), so the fix was to use the token set the design system already
 * shipped.
 *
 * **2. Colour follows the entity, never its rank.**
 * The old code did `SERIES[i % SERIES.length]` over a list sorted by spend, so
 * a program changed colour whenever another program out-spent it, and any
 * filter that changed the series count repainted the survivors. Hashing the
 * stable id instead means a program keeps its colour for good.
 *
 * Re-validate after any change:
 *   node scripts/validate_palette.js "<the six>" --mode light
 *   node scripts/validate_palette.js "<the six>" --mode dark --surface "#14110b"
 */

/** Fixed order. Never cycled beyond six; see `overflowSlice`. */
export const CATEGORICAL_SLOTS = 6;

const token = (n: number) => `var(--ml-chart-cat-${n})`;

/**
 * Deterministic slot for a stable entity id.
 *
 * A hash rather than an index, so the colour is a property of the program and
 * survives sorting, filtering, and a sibling being added or removed.
 */
export function categoricalSlot(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return (h % CATEGORICAL_SLOTS) + 1;
}

/** The CSS variable for an entity's colour. */
export function categoricalColor(id: string): string {
  return token(categoricalSlot(id));
}

/**
 * Assign colours across a set, keeping them distinct.
 *
 * The hash alone can collide, and two adjacent slices sharing a hue is exactly
 * what the separation checks exist to prevent. So collisions walk forward to
 * the next free slot; past six, entities legitimately share, which is the
 * signal to fold the tail into "Other" rather than to invent a seventh hue.
 */
export function assignCategoricalColors(ids: readonly string[]): Record<string, string> {
  const taken = new Set<number>();
  const out: Record<string, string> = {};
  for (const id of ids) {
    let slot = categoricalSlot(id);
    for (let tries = 0; tries < CATEGORICAL_SLOTS && taken.has(slot); tries += 1) {
      slot = (slot % CATEGORICAL_SLOTS) + 1;
    }
    taken.add(slot);
    out[id] = token(slot);
  }
  return out;
}
