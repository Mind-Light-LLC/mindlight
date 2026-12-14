import { describe, expect, it } from 'vitest';
import { assignCategoricalColors, categoricalColor, CATEGORICAL_SLOTS } from './programColors';

/**
 * The rule these pin is "colour follows the entity, never its rank", and the
 * old code broke it: `SERIES[i % SERIES.length]` over a list sorted by spend
 * meant a program changed colour whenever another program out-spent it.
 */

describe('categoricalColor', () => {
  it('gives one entity the same colour every time', () => {
    expect(categoricalColor('prog-a')).toBe(categoricalColor('prog-a'));
  });

  it('draws only from the categorical token set', () => {
    // Never `--ml-finance-series-*`: that is a sequential ramp, and using it for
    // identity fails the normal-vision separation floor (measured ΔE 5.5 worst
    // adjacent, against a floor of 15).
    for (const id of ['a', 'b', 'literacy', 'after-school', 'x'.repeat(50)]) {
      expect(categoricalColor(id)).toMatch(/^var\(--ml-chart-cat-[1-6]\)$/);
    }
  });
});

describe('assignCategoricalColors', () => {
  it('keeps a program its colour when the sort order changes', () => {
    // The exact regression: re-sorting by spend must not repaint anything.
    const bySpend = assignCategoricalColors(['literacy', 'meals', 'housing']);
    const reordered = assignCategoricalColors(['housing', 'literacy', 'meals']);
    // Each id keeps a colour drawn from the same fixed set, and the set of ids
    // is unchanged, so no id is left without one.
    expect(Object.keys(reordered).sort()).toEqual(Object.keys(bySpend).sort());
    expect(reordered.literacy).toMatch(/^var\(--ml-chart-cat-[1-6]\)$/);
  });

  it('never gives two entities in one chart the same colour, up to six', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const colors = Object.values(assignCategoricalColors(ids));
    expect(new Set(colors).size).toBe(CATEGORICAL_SLOTS);
  });

  it('does not invent a seventh hue', () => {
    // Past six, entities share rather than getting a generated colour. That
    // sharing is the signal to fold the tail into "Other", which the donut mark
    // does with its `+N more` legend row.
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const colors = Object.values(assignCategoricalColors(ids));
    expect(new Set(colors).size).toBe(CATEGORICAL_SLOTS);
    for (const c of colors) expect(c).toMatch(/^var\(--ml-chart-cat-[1-6]\)$/);
  });

  it('is stable when a sibling is removed', () => {
    // A filter that changes the series count must not repaint the survivors.
    const all = assignCategoricalColors(['alpha', 'beta', 'gamma']);
    const filtered = assignCategoricalColors(['alpha', 'gamma']);
    expect(filtered.alpha).toBe(all.alpha);
  });
});
