import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  buildMoneyDonutSlices,
  isUnassignedLabel,
  MONEY_FOLD_HUE,
  MONEY_SLICE_HUES,
  MONEY_UNASSIGNED_HUE,
} from './moneyDonutModel';
import { DonutSvg, LegendRow } from './MoneyDonutPresentation';

const entry = (label: string, amountUsd: number, isUnassigned = false) => ({
  key: label,
  label,
  amountUsd,
  isUnassigned,
});

describe('MONEY_SLICE_HUES and neutral tokens', () => {
  it('uses CSS finance-series variables so light and evening scenes invert lightness', () => {
    expect(MONEY_SLICE_HUES).toEqual([
      'var(--ml-finance-series-1)',
      'var(--ml-finance-series-2)',
      'var(--ml-finance-series-3)',
      'var(--ml-finance-series-4)',
      'var(--ml-finance-series-5)',
    ]);
    for (const hue of MONEY_SLICE_HUES) {
      expect(hue).not.toMatch(/#[0-9a-f]/i);
    }
  });

  it('uses scene-aware CSS tokens for fold and unassigned slices, never ramp steps or raw hexes', () => {
    for (const neutral of [MONEY_FOLD_HUE, MONEY_UNASSIGNED_HUE]) {
      expect(neutral).toContain('var(--ml-color-text-muted');
      expect(neutral).toContain('var(--ml-color-bg-surface');
      expect(neutral).not.toContain('--ml-finance-series-');
      expect(neutral).not.toMatch(/^#[0-9a-f]{3,8}$/i);
    }
    expect(MONEY_FOLD_HUE).not.toBe(MONEY_UNASSIGNED_HUE);
  });

  it('renders SVG strokes and neutral legend rows with theme CSS variables in both scenes', () => {
    const { slices } = buildMoneyDonutSlices(
      [
        entry('Youth Mentoring', 5000),
        entry('Clean Water', 3000),
        entry('Unassigned program', 1200, true),
      ],
      1,
      'programs',
    );
    const { container } = render(
      React.createElement(
        'div',
        null,
        React.createElement(DonutSvg, { slices, ariaLabel: 'Money in by program' }),
        slices.map((s) => React.createElement(LegendRow, { key: s.key, s })),
      ),
    );
    const circles = container.querySelectorAll('circle');
    expect(circles).toHaveLength(3);
    expect(circles[0].getAttribute('stroke')).toBe('var(--ml-finance-series-1)');
    expect(circles[1].getAttribute('stroke')).toBe(MONEY_FOLD_HUE);
    expect(circles[2].getAttribute('stroke')).toBe(MONEY_UNASSIGNED_HUE);
    expect(container.innerHTML).toContain('var(--ml-color-text-muted');
    expect(container.innerHTML).not.toContain('#666666');
  });
});

describe('buildMoneyDonutSlices', () => {
  it('gives each ranked program its own hue in fixed order', () => {
    const { slices } = buildMoneyDonutSlices(
      [entry('Youth Mentoring', 48200), entry('Clean Water', 36750), entry('Food Bank', 22300)],
      5,
      'programs',
    );
    expect(slices.map((s) => s.color)).toEqual([...MONEY_SLICE_HUES.slice(0, 3)]);
    expect(new Set(slices.map((s) => s.color)).size).toBe(3);
    expect(slices.every((s) => !s.isNeutral)).toBe(true);
  });

  it('keeps unassigned money as its own neutral slice, never folded away', () => {
    const { slices } = buildMoneyDonutSlices(
      [entry('Youth Mentoring', 5000), entry('Unassigned program', 1200, true)],
      5,
      'programs',
    );
    expect(slices).toHaveLength(2);
    const unassigned = slices[1];
    expect(unassigned).toMatchObject({
      label: 'Unassigned',
      color: MONEY_UNASSIGNED_HUE,
      isNeutral: true,
      isUnassigned: true,
      amountUsd: 1200,
    });
  });

  it('folds overflow into "Everything else" and keeps unassigned separate from it', () => {
    const many = Array.from({ length: 7 }, (_, i) => entry(`Program ${i}`, 1000 - i));
    const { slices } = buildMoneyDonutSlices(
      [...many, entry('Untagged', 300, true)],
      5,
      'programs',
    );
    expect(slices).toHaveLength(7); // 5 named + fold + unassigned
    expect(slices[5]).toMatchObject({
      label: 'Everything else',
      category: '2 programs',
      color: MONEY_FOLD_HUE,
      isNeutral: true,
      isUnassigned: false,
    });
    expect(slices[6]).toMatchObject({ label: 'Unassigned', isUnassigned: true });
    expect(slices.reduce((s, x) => s + x.pct, 0)).toBeCloseTo(100, 5);
  });

  it('returns empty on zero total and drops non-positive amounts', () => {
    expect(buildMoneyDonutSlices([entry('A', 0), entry('B', NaN)]).slices).toEqual([]);
  });
});

describe('isUnassignedLabel', () => {
  it('recognizes the rollup wording for untagged money', () => {
    for (const l of ['Unassigned program', 'Unattributed', 'unlabeled', 'Untagged spend']) {
      expect(isUnassignedLabel(l), l).toBe(true);
    }
    expect(isUnassignedLabel('Youth Mentoring')).toBe(false);
    expect(isUnassignedLabel(null)).toBe(false);
  });
});
