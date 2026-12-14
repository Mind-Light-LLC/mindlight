import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { outsideBarLabel, NARROW_BAR_PCT } from './v8BarLabels';
import { V8Area, V8Bars, V8Battery, V8Sankey, V8YearRings } from './v8Charts';
import { V8Donut, V8Gantt } from './v8ExtraCharts';
import { V8Pyramid } from './v8Pyramid';
import { assertZeroBubbleOverflow } from './stencils/stencilLayout';
import { ganttLanes, pyramidTiers } from './stencils/expanded/expandedStencilFixtures';
import motion from './v8Motion.module.css';

const MOTION_CSS = readFileSync(resolve(__dirname, 'v8Motion.module.css'), 'utf8');

describe('V8 chart motion', () => {
  it('raises prior ghosts first, then each stacked column with a 28ms index stagger', () => {
    const { container } = render(
      <V8Bars
        d={{
          cols: [
            [3, 2],
            [4, 1],
            [5, 0],
          ],
          slots: 4,
          ax: ['J', 'F', 'M', 'A'],
          prior: [4, 4, 4],
        }}
      />,
    );
    const cols = container.querySelectorAll(`.${motion.barCol}`);
    expect(cols).toHaveLength(3);
    expect((cols[2] as HTMLElement).style.getPropertyValue('--col-idx')).toBe('2');
    expect((cols[0] as HTMLElement).style.getPropertyValue('--bar-lead')).toBe('200ms');
    expect(container.querySelectorAll(`.${motion.priorRise}`)).toHaveLength(3);
    expect(container.querySelectorAll(`.${motion.barSeg}`).length).toBeGreaterThan(0);
  });

  it('sweeps each ring with a ring index and fades the pace line in after', () => {
    const { container } = render(
      <V8YearRings
        rings={[
          ['Raised', 64, 'red'],
          ['Pledged', 30, 'blue'],
        ]}
        pace={0.5}
      />,
    );
    const rings = container.querySelectorAll(`circle.${motion.ringSweep}`);
    expect(rings).toHaveLength(2);
    expect(rings[1]?.getAttribute('pathLength')).toBe('100');
    expect((rings[1] as SVGElement).style.getPropertyValue('--ring-idx')).toBe('1');
    expect(container.querySelector(`line.${motion.paceFade}`)).not.toBeNull();
  });

  it('wipes the area left to right, haloes the endpoint and charges battery cells in turn', () => {
    const { container } = render(
      <>
        <V8Area v={[1, 3, 2, 5]} />
        <V8Battery months={6.5} exact />
      </>,
    );
    expect(container.querySelector(`svg.${motion.areaWipe}`)).not.toBeNull();
    expect(container.querySelector(`.${motion.dotHalo}`)).not.toBeNull();
    const cells = container.querySelectorAll(`.${motion.cellCharge}`);
    expect(cells).toHaveLength(12);
    expect((cells[11] as HTMLElement).style.getPropertyValue('--cell-idx')).toBe('11');
  });

  it('scales Sankey pillars in and reveals the ribbons as one group', () => {
    const { container } = render(
      <V8Sankey
        f={{
          src: [
            ['Grants', 60],
            ['People', 40],
          ],
          mid: [['Operating', 100]],
          dst: [
            ['Programs', 70],
            ['Admin', 30],
          ],
          a: [
            [0, 0, 60],
            [1, 0, 40],
          ],
          b: [
            [0, 0, 70],
            [0, 1, 30],
          ],
        }}
      />,
    );
    expect(container.querySelectorAll(`g.${motion.sankeyRibbons}`)).toHaveLength(1);
    expect(container.querySelectorAll(`rect.${motion.sankeyPillar}`)).toHaveLength(5);
    expect(container.querySelectorAll(`.${motion.sankeyLabel}[data-stencil-bubble]`)).toHaveLength(
      5,
    );
  });

  it('grows Gantt lanes with a 45ms lane stagger and drops the today line in', () => {
    const { container } = render(
      <V8Gantt lanes={ganttLanes(false)} axis={['Jan', 'Jun', 'Dec']} todayPct={40} />,
    );
    const bars = container.querySelectorAll(`.${motion.ganttGrow}`);
    expect(bars).toHaveLength(4);
    expect((bars[3] as HTMLElement).style.getPropertyValue('--lane-idx')).toBe('3');
    expect(container.querySelector(`.${motion.todayDrop}`)).not.toBeNull();
  });

  it('cascades pyramid tiers top down', () => {
    const { container } = render(<V8Pyramid tiers={pyramidTiers(false)} />);
    const tiers = container.querySelectorAll(`.${motion.tierCascade}`);
    expect(tiers).toHaveLength(4);
    expect((tiers[3] as HTMLElement).style.getPropertyValue('--tier-idx')).toBe('3');
  });

  it('declares the planned timings and snaps to 0ms for reduced motion and snapshots', () => {
    expect(MOTION_CSS).toMatch(/\.barCol \{[^}]*420ms cubic-bezier\(0\.22, 1, 0\.36, 1\)/);
    expect(MOTION_CSS).toMatch(/\.priorRise \{[^}]*260ms/);
    expect(MOTION_CSS).toMatch(/\.ringSweep\[pathLength\] \{[^}]*560ms[^}]*60ms/);
    expect(MOTION_CSS).toMatch(/\.areaWipe \{[^}]*520ms/);
    expect(MOTION_CSS).toMatch(/\.cellCharge \{[^}]*32ms/);
    expect(MOTION_CSS).toMatch(/\.sankeyPillar \{[^}]*220ms/);
    expect(MOTION_CSS).toMatch(/\.sankeyRibbons \{[^}]*480ms/);
    expect(MOTION_CSS).toMatch(/\.ganttGrow \{[^}]*440ms[^}]*45ms/);
    expect(MOTION_CSS).toMatch(/\.tierCascade \{[^}]*360ms[^}]*45ms/);
    expect(MOTION_CSS).toContain('@media (prefers-reduced-motion: reduce)');
    expect(MOTION_CSS).toContain(":global([data-motion='settled']) .ganttGrow");
    expect(MOTION_CSS.match(/animation-duration: 0ms !important/g)).toHaveLength(2);
  });
});

describe('outside-bar labels', () => {
  it('puts a narrow capsule label past its right edge, or before its start near the end', () => {
    expect(NARROW_BAR_PCT).toBe(34);
    expect(outsideBarLabel(10, 40)).toBeNull();
    expect(outsideBarLabel(30, 8)).toEqual({
      side: 'right',
      style: { left: 'calc(38.00% + 6px)' },
    });
    expect(outsideBarLabel(82, 12)).toEqual({
      side: 'left',
      style: { right: 'calc(18.00% + 6px)' },
    });
  });

  it('draws Gantt amounts outside bars under 34% wide and inside the rest', () => {
    const { container } = render(<V8Gantt lanes={ganttLanes(true)} axis={['Jan', 'Jun', 'Dec']} />);
    const outside = screen.getAllByTestId('v8-gantt-outside-label');
    expect(outside.map((el) => el.textContent)).toEqual(['$12.5M', '$40K']);
    for (const el of outside) {
      expect(el.className).toContain(motion.ganttAmtOutside);
      expect(el).toHaveAttribute('data-stencil-bubble');
    }
    const placements = [...container.querySelectorAll('[data-label-placement]')].map((el) =>
      el.getAttribute('data-label-placement'),
    );
    expect(placements).toEqual(['inside', 'outside-right', 'outside-left', 'inside']);
    expect(MOTION_CSS).toMatch(/\.ganttAmtOutside \{[^}]*white-space: nowrap/);
    assertZeroBubbleOverflow(container);
  });

  it('draws pyramid labels outside tiers under 34% wide', () => {
    const { container } = render(<V8Pyramid tiers={pyramidTiers(true)} />);
    const outside = screen.getAllByTestId('v8-pyramid-outside-label');
    expect(outside).toHaveLength(1);
    expect(outside[0]?.textContent).toBe('$1M+ \u00b7 $12.5M');
    expect(outside[0]?.getAttribute('style')).toContain('calc(61% + 6px)');
    expect(container.querySelector('[data-label-placement="outside-right"]')?.textContent).toBe('');
    assertZeroBubbleOverflow(container);
  });

  it('marks donut legend rows as bubbles', () => {
    const { container } = render(
      <V8Donut rings={[{ label: 'Raised', pct: 60, valueLabel: '$60K' }]} pace={0.5} />,
    );
    expect(container.querySelectorAll('[data-stencil-bubble]')).toHaveLength(1);
  });
});
