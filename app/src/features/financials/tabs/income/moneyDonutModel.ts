/**
 * Generic slice model behind the Money In donut (both dimensions): entries
 * ranked by dollars, top N carrying the finance ramp, the tail folded into one
 * neutral "Everything else" slice, and unassigned money kept as its OWN neutral
 * slice: visible, never hidden inside the fold.
 *
 * Hues come from `--ml-finance-series-1..5`, the theme-aware single-hue
 * sequential ramp (darkest to lightest in the morning scene, lightest to
 * deepest in the evening scene). Slices are already ranked by dollars here, so
 * the ramp makes rank the encoding in both scenes without hardcoded light-only
 * hexes that vanish on dark grounds.
 *
 * Neutrals are designated fold/unassigned buckets: identity for them comes from
 * the direct label, not hue, and they must never be a ramp step, so a gap in
 * the books cannot read as a category. Mixing `--ml-color-text-muted` against
 * `--ml-color-bg-surface` keeps both neutral buckets legible and recessed
 * relative to the green ramp in morning and evening alike. Never cycle or
 * generate extra hues; overflow always folds.
 */

/**
 * Five ramp steps for the top-N slices. The ramp carries six; the sixth step is
 * held back so a slice stays clearly separated from the neutral buckets.
 */
export const MONEY_SLICE_HUES = [
  'var(--ml-finance-series-1)',
  'var(--ml-finance-series-2)',
  'var(--ml-finance-series-3)',
  'var(--ml-finance-series-4)',
  'var(--ml-finance-series-5)',
] as const;
/** Designated neutral for the "Everything else" fold. */
export const MONEY_FOLD_HUE =
  'color-mix(in srgb, var(--ml-color-text-muted, #64748b) 58%, var(--ml-color-bg-surface, #f8fafc))';
/** Softer designated neutral for unassigned/untagged money (legend adds the amber tag). */
export const MONEY_UNASSIGNED_HUE =
  'color-mix(in srgb, var(--ml-color-text-muted, #94a3b8) 40%, var(--ml-color-bg-surface, #f8fafc))';

export type MoneyDonutEntry = {
  key: string;
  label: string;
  /** Small legend annotation (vendor category, counts, ...). */
  category?: string | null;
  amountUsd: number;
  /** Untagged money: rendered as its own neutral slice with a needs-tags row. */
  isUnassigned?: boolean;
};

export type MoneyDonutSlice = {
  key: string;
  label: string;
  category: string | null;
  amountUsd: number;
  pct: number;
  color: string;
  /** Designated-neutral slice (fold or unassigned): label carries identity. */
  isNeutral: boolean;
  isUnassigned: boolean;
};

const UNASSIGNED_LABEL = /unassigned|unattributed|unlabeled|untagged/i;

/** True when a rollup label denotes untagged money rather than a real entity. */
export function isUnassignedLabel(label: string | null | undefined): boolean {
  return UNASSIGNED_LABEL.test(label ?? '');
}

export function buildMoneyDonutSlices(
  entries: readonly MoneyDonutEntry[],
  topN = 5,
  foldNoun = 'items',
): { slices: MoneyDonutSlice[]; totalUsd: number } {
  const positive = entries
    .map((e) => ({ ...e, amountUsd: Number.isFinite(e.amountUsd) ? Math.abs(e.amountUsd) : 0 }))
    .filter((e) => e.amountUsd > 0);

  const totalUsd = positive.reduce((s, e) => s + e.amountUsd, 0);
  if (totalUsd <= 0) return { slices: [], totalUsd: 0 };

  const named = positive.filter((e) => !e.isUnassigned).sort((a, b) => b.amountUsd - a.amountUsd);
  const unassignedUsd = positive.filter((e) => e.isUnassigned).reduce((s, e) => s + e.amountUsd, 0);

  const slices: MoneyDonutSlice[] = named.slice(0, topN).map((e, i) => ({
    key: e.key,
    label: e.label,
    category: e.category ?? null,
    amountUsd: e.amountUsd,
    pct: (e.amountUsd / totalUsd) * 100,
    color: MONEY_SLICE_HUES[i],
    isNeutral: false,
    isUnassigned: false,
  }));

  const tail = named.slice(topN);
  if (tail.length > 0) {
    const amountUsd = tail.reduce((s, e) => s + e.amountUsd, 0);
    slices.push({
      key: '__fold',
      label: 'Everything else',
      category: `${tail.length} ${foldNoun}`,
      amountUsd,
      pct: (amountUsd / totalUsd) * 100,
      color: MONEY_FOLD_HUE,
      isNeutral: true,
      isUnassigned: false,
    });
  }

  if (unassignedUsd > 0) {
    slices.push({
      key: '__unassigned',
      label: 'Unassigned',
      category: null,
      amountUsd: unassignedUsd,
      pct: (unassignedUsd / totalUsd) * 100,
      color: MONEY_UNASSIGNED_HUE,
      isNeutral: true,
      isUnassigned: true,
    });
  }

  return { slices, totalUsd };
}
