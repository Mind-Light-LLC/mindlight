import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PhilActionsCard } from './PhilActionsCard';
import { PhilDemoCard } from './PhilDemoCard';
import { PhilReportsCard } from './PhilReportsCard';
import { PhilHeroShowcase } from './PhilHeroShowcase';
import { PHIL_UNIT, u } from './philShell';

/**
 * The Phil hero cards have to resize as ONE object: the box, the type, the
 * icons and the spacing all moving together. They did not, and the two ends of
 * that failure looked different enough to hide each other — a 360px sticker
 * beside a 4.2rem headline on a wide display, crushed tool rows under ~380px.
 *
 * Both ends had the same cause: sizes pinned to the document root while the box
 * was pinned to the viewport. So what is pinned here is the invariant, not the
 * numbers. Every size that carries type or spacing must resolve through
 * `--phil-u`; a value re-pinned to a bare `rem` or `px` fails, which is the only
 * way the defect can come back.
 *
 * Reduced motion is forced so both cards render their FINISHED state. Held at
 * phase 0 they show a header and one bubble, and the doc cards and the program
 * plan — the densest, most crushable parts, and the ones the bug was visible in
 * — never mount at all.
 */

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...actual, useReducedMotion: () => true };
});

/** Drives the showcase's `(min-width: 1024px)` gate. jsdom has no layout, so
 *  the query is what stands in for a viewport here. */
function matchMediaReturns(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// Properties whose value moves the card's apparent size. Colour, weight,
// shadow and unitless line-height are deliberately not here.
const SIZED = [
  'font-size',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'gap',
  'row-gap',
  'column-gap',
  'margin-top',
  'margin-bottom',
  'width',
  'height',
  'max-width',
  'border-radius',
];

// Lengths that correctly do NOT scale: a hairline stays a hairline, a pill
// radius is a shape not a size, and 1px of optical nudge on the caret is noise
// at any scale.
const NON_SCALING = new Set(['0', '0px', 'auto', '100%', '999px', '1px', 'var(--phil-u)']);

function offendingDeclarations(root: HTMLElement): string[] {
  const bad: string[] = [];
  root.querySelectorAll<HTMLElement>('*').forEach((el) => {
    SIZED.forEach((prop) => {
      const value = el.style.getPropertyValue(prop).trim();
      if (!value || NON_SCALING.has(value)) return;
      if (value.includes('var(--phil-u)')) return;
      bad.push(`<${el.tagName.toLowerCase()}> ${prop}: ${value}`);
    });
  });
  return bad;
}

describe('the Phil hero cards scale as one object', () => {
  it('derives the unit from the card, not the viewport', () => {
    // cqw, not vw. The wrapper's width has two branches (the clamp and the
    // narrow-viewport max-width); a viewport-derived size can only track one of
    // them, and drifts out of lockstep on the other.
    expect(PHIL_UNIT).toContain('cqw');
    expect(PHIL_UNIT).not.toMatch(/\dvw/);
    expect(u(0.72)).toBe('calc(var(--phil-u) * 0.72)');
  });

  it('declares the container the unit reads, in both placements', () => {
    // Without container-type the cqw resolves against the small-viewport
    // fallback and the card silently stops scaling. Nothing else fails.
    matchMediaReturns(true);
    const overlay = render(<PhilHeroShowcase placement="overlay" />).container
      .firstElementChild as HTMLElement;
    expect(overlay.style.getPropertyValue('container-type')).toBe('inline-size');
    // Widened 2026-09-14: the passes now render the report page and the staged
    // actions, and at 21vw neither could be read. 320px at the 1024 floor,
    // 27vw through the laptop band, 456px ceiling.
    expect(overlay.style.getPropertyValue('width')).toBe('clamp(20rem, 27vw, 28.5rem)');
    expect(overlay.style.getPropertyValue('max-width')).toBe('calc(100vw - 2rem)');

    matchMediaReturns(false);
    const inline = render(<PhilHeroShowcase placement="inline" />).container
      .firstElementChild as HTMLElement;
    expect(inline.style.getPropertyValue('container-type')).toBe('inline-size');
  });

  it('never floats the card over the hero controls on a narrow screen', () => {
    // Measured on production before the split: at 375px the overlay covered the
    // search input and the giving-map link. Absolute positioning cannot resolve
    // that, so below the threshold the overlay is not rendered at all and the
    // inline form takes over in normal flow.
    matchMediaReturns(false);
    expect(render(<PhilHeroShowcase placement="overlay" />).container.firstElementChild).toBeNull();

    const inline = render(<PhilHeroShowcase placement="inline" />).container
      .firstElementChild as HTMLElement;
    expect(inline.style.getPropertyValue('position')).toBe('relative');
    // Fills the phone column and stops at 26rem on a tablet. Pinned because it
    // is half of the same knob as the ratio in philShell: the card sizes off its
    // own width, so moving one without the other makes the phone card grow
    // while the desktop card shrinks.
    expect(inline.style.getPropertyValue('max-width')).toBe('26rem');
  });

  it('shows exactly one placement at any width', () => {
    // Both are mounted by the hero. Two live at once would stack the same
    // animation twice; none live would drop the demo entirely.
    for (const wide of [true, false]) {
      matchMediaReturns(wide);
      const live = (['overlay', 'inline'] as const).filter(
        (placement) =>
          render(<PhilHeroShowcase placement={placement} />).container.firstElementChild !== null,
      );
      expect(live).toHaveLength(1);
      expect(live[0]).toBe(wide ? 'overlay' : 'inline');
    }
  });

  it.each([
    ['PhilDemoCard', <PhilDemoCard key="d" active={false} />],
    ['PhilReportsCard', <PhilReportsCard key="r" active={false} />],
    ['PhilActionsCard', <PhilActionsCard key="a" active={false} />],
  ])('%s sizes everything through the unit', (_name, element) => {
    const { container } = render(element);
    const shell = container.querySelector('aside') as HTMLElement;
    // The dense result blocks are the point of the sweep; prove they mounted.
    expect(shell.querySelectorAll('svg').length).toBeGreaterThanOrEqual(5);
    expect(shell.style.getPropertyValue('--phil-u')).toBe(PHIL_UNIT);
    expect(shell.style.getPropertyValue('font-size')).toBe('var(--phil-u)');
    expect(offendingDeclarations(shell)).toEqual([]);
  });
});
