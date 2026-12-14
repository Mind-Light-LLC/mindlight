import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildSlices } from './ProgramSpendPie';
import ProgramSpendPie from './ProgramSpendPie';

const row = (id: string, name: string, actual: number) => ({
  programId: id,
  programName: name,
  planned: 0,
  actual,
  variance: -actual,
});

const mockBudgets = vi.hoisted(() => ({ value: { rows: [], loading: false, error: null } }));
vi.mock('../hooks/useProgramBudgets', () => ({
  useProgramBudgets: () => mockBudgets.value,
}));

describe('buildSlices', () => {
  it('drops programs with no spend, because a zero slice is not a slice', () => {
    const slices = buildSlices([row('a', 'A', 100), row('b', 'B', 0)]);
    expect(slices.map((s) => s.label)).toEqual(['A']);
  });

  it('returns nothing when no program has spend', () => {
    expect(buildSlices([row('a', 'A', 0), row('b', 'B', 0)])).toEqual([]);
  });

  it('orders largest first', () => {
    const slices = buildSlices([row('a', 'A', 10), row('b', 'B', 90), row('c', 'C', 50)]);
    expect(slices.map((s) => s.label)).toEqual(['B', 'C', 'A']);
  });

  it('groups the tail past five, so a nine program org stays readable', () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(`p${i}`, `P${i}`, 100 - i));
    const slices = buildSlices(rows);
    expect(slices).toHaveLength(6);
    expect(slices[5].label).toBe('4 more programs');
    // The grouped slice must carry the tail's real total, or the pie lies.
    expect(slices[5].value).toBe(95 + 94 + 93 + 92);
  });

  it('does not group when exactly five programs spend', () => {
    const rows = Array.from({ length: 5 }, (_, i) => row(`p${i}`, `P${i}`, 10));
    expect(buildSlices(rows)).toHaveLength(5);
  });

  // REVERSED 2026-08-25 (R3). This required the finance ramp, and the "never a
  // raw hex" half of its intent is kept below. The ramp half was wrong:
  // `--ml-finance-series-1..6` is one green from #064e3b to #86efac, a
  // SEQUENTIAL ramp, and this chart uses colour for IDENTITY. Measured with the
  // palette validator, using it categorically fails every check; the worst
  // adjacent pair separates by ΔE 5.5 against a normal-vision floor of 15, so
  // full-colour readers could not tell one program from the next either.
  // `--ml-chart-cat-1..6` already existed, is six distinct hues, and PASSES in
  // both themes (worst adjacent ΔE 19.5 light, 19.2 dark).
  it('every slice takes a colour from the categorical set, never a raw hex', () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(`p${i}`, `P${i}`, 100 - i));
    for (const s of buildSlices(rows)) {
      expect(s.color).toMatch(/^var\(--ml-chart-cat-[1-6]\)$/);
    }
  });

  it('keeps a program its colour when another program out-spends it', () => {
    // The rank bug: slices were coloured by sorted position, so a program
    // changed colour whenever the ordering moved underneath it.
    const before = buildSlices([row('alpha', 'Alpha', 100), row('beta', 'Beta', 50)]);
    const after = buildSlices([row('alpha', 'Alpha', 10), row('beta', 'Beta', 900)]);
    const colorOf = (slices: ReturnType<typeof buildSlices>, id: string) =>
      slices.find((s) => s.id === id)?.color;
    expect(colorOf(after, 'alpha')).toBe(colorOf(before, 'alpha'));
    expect(colorOf(after, 'beta')).toBe(colorOf(before, 'beta'));
  });
});

describe('ProgramSpendPie', () => {
  it('says nothing is coded rather than drawing a chart from zeros', () => {
    mockBudgets.value = {
      rows: [row('a', 'A', 0), row('b', 'B', 0)],
      loading: false,
      error: null,
    };
    render(<ProgramSpendPie nonprofitId="np-1" />);
    expect(screen.getByText(/No spend is coded to a program yet, across 2 programs/i)).toBeTruthy();
  });

  it('distinguishes a failed read from an empty chart', () => {
    mockBudgets.value = { rows: [], loading: false, error: new Error('boom') };
    render(<ProgramSpendPie nonprofitId="np-1" />);
    expect(screen.getByRole('alert').textContent).toMatch(/read failure, not an empty chart/i);
  });

  it('renders the donut and a legend entry per slice when there is spend', () => {
    mockBudgets.value = {
      rows: [row('a', 'Youth', 750), row('b', 'Food', 250)],
      loading: false,
      error: null,
    };
    render(<ProgramSpendPie nonprofitId="np-1" />);
    expect(screen.getByRole('img', { name: /spend by program/i })).toBeTruthy();
    expect(screen.getByText('Youth')).toBeTruthy();
    expect(screen.getByText(/\$750 · 75%/)).toBeTruthy();
    expect(screen.getByText(/\$250 · 25%/)).toBeTruthy();
  });
});

describe('ProgramSpendPie · density (R2)', () => {
  it('draws no placeholder ring in the empty state', () => {
    // The 160x160 dashed circle reserved a chart's worth of height to draw the
    // absence of a chart, which is the shrink-instead-of-delete move R2 exists
    // to stop. The sentence beside it already said everything the ring did.
    mockBudgets.value = { rows: [row('a', 'A', 0)], loading: false, error: null };
    const { container } = render(<ProgramSpendPie nonprofitId="np-1" />);
    // Not `svg` outright: the card header carries a lucide icon. The ring was a
    // dashed circle, and the real donut is the labelled chart.
    expect(container.querySelector('[stroke-dasharray]')).toBeNull();
    expect(container.querySelector('[role="img"]')).toBeNull();
    expect(screen.getByText(/no spend is coded to a program yet/i)).toBeTruthy();
  });

  it('still draws the donut once a program has spend', () => {
    mockBudgets.value = { rows: [row('a', 'A', 500)], loading: false, error: null };
    const { container } = render(<ProgramSpendPie nonprofitId="np-1" />);
    expect(container.querySelector('[role="img"]')).not.toBeNull();
  });
});
