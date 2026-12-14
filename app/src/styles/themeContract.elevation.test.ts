import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * THE ELEVATION LADDER, asserted rather than described.
 *
 * On a dark ground a shadow cannot say "this is in front", because there is
 * nothing darker for it to be. Elevation has to be lightness. Before
 * 2026-08-25 this product's evening surfaces spanned 0.72 luminance points and
 * the top of the stack was the bottom of it: `--ml-glass-overlay-bg` resolved
 * to L=0.94% while `--ml-color-surface-card` resolved to L=1.18%, so every
 * modal in the workspace rendered darker than the card it opened over.
 *
 * Nothing failed. The design gate's `surface` rule passes any translucent wash
 * on the reasoning that a tint composes over any ground, which is true and
 * says nothing about whether the tints are ORDERED. That is the gap this file
 * closes: the gate checks that a surface is themeable, and this checks that
 * the themed values form a ladder.
 *
 * These tests read the CSS as text and composite the values themselves. That
 * is deliberate — jsdom does not resolve `var()` chains or alpha compositing,
 * so asking a headless browser would prove less than the arithmetic does.
 */

const css = readFileSync(resolve(process.cwd(), 'src/styles/theme-contract.css'), 'utf8');

const EVENING = ":root[data-ml-scene='evening']";
const MORNING = ":root[data-ml-scene='morning']";

function blockFor(selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `selector not found: ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open, close);
}

function declaration(block: string, name: string): string {
  const m = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(block);
  expect(m, `declaration not found: ${name}`).toBeTruthy();
  return (m as RegExpExecArray)[1].trim();
}

type Rgb = [number, number, number];

function parseHex(value: string): Rgb {
  const m = /#([0-9a-fA-F]{6})/.exec(value);
  expect(m, `not a hex colour: ${value}`).toBeTruthy();
  const body = (m as RegExpExecArray)[1];
  return [0, 2, 4].map((i) => parseInt(body.slice(i, i + 2), 16)) as Rgb;
}

function parseRgba(value: string): { rgb: Rgb; alpha: number } {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/.exec(value);
  expect(m, `not an rgba(): ${value}`).toBeTruthy();
  const g = m as RegExpExecArray;
  return {
    rgb: [Number(g[1]), Number(g[2]), Number(g[3])] as Rgb,
    alpha: g[4] === undefined ? 1 : Number(g[4]),
  };
}

function composite(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  return fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha))) as Rgb;
}

/** WCAG relative luminance, 0..1. */
function luminance([r, g, b]: Rgb): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The four tier literals for a scene, in order. */
function tiers(selector: string): Rgb[] {
  const block = blockFor(selector);
  return [0, 1, 2, 3].map((i) => parseHex(declaration(block, `--ml-elev-${i}`)));
}

describe('the ladder exists in both scenes', () => {
  it('declares four tiers per scene', () => {
    for (const scene of [EVENING, MORNING]) {
      const block = blockFor(scene);
      for (const i of [0, 1, 2, 3]) {
        expect(block, `${scene} is missing --ml-elev-${i}`).toContain(`--ml-elev-${i}:`);
      }
    }
  });

  it('gives the two scenes different tiers, or the switch does nothing', () => {
    const evening = tiers(EVENING).map((t) => t.join(','));
    const morning = tiers(MORNING).map((t) => t.join(','));
    expect(evening).not.toEqual(morning);
  });
});

describe('higher is lighter — the rule that makes dark mode readable', () => {
  it.each([
    ['evening', EVENING],
    ['morning', MORNING],
  ])('%s tiers ascend in luminance, with no inversion', (_label, selector) => {
    const ls = tiers(selector).map(luminance);
    for (let i = 1; i < ls.length; i++) {
      expect(
        ls[i],
        `--ml-elev-${i} (L=${(ls[i] * 100).toFixed(2)}%) must be lighter than --ml-elev-${i - 1} (L=${(ls[i - 1] * 100).toFixed(2)}%)`,
      ).toBeGreaterThan(ls[i - 1]);
    }
  });

  it('the evening ladder is not flat: every step is a real one', () => {
    // Apple's iOS dark elevated set steps 1.17 / 1.36 / 1.72 luminance points
    // (#000000 -> #1c1c1e -> #2c2c2e -> #3a3a3c). A step under 0.8 is the flat
    // ladder this file was written to prevent; the old spread was 0.72 TOTAL.
    const ls = tiers(EVENING).map(luminance);
    for (let i = 1; i < ls.length; i++) {
      const step = (ls[i] - ls[i - 1]) * 100;
      expect(
        step,
        `step ${i - 1}->${i} is only ${step.toFixed(2)} luminance points`,
      ).toBeGreaterThan(0.8);
    }
  });

  it('adjacent evening tiers separate enough to read without a border', () => {
    const t = tiers(EVENING);
    for (let i = 1; i < t.length; i++) {
      expect(
        contrast(t[i], t[i - 1]),
        `tiers ${i - 1} and ${i} are indistinguishable`,
      ).toBeGreaterThan(1.1);
    }
  });
});

describe('the glass tiers sit ON the ladder, not beside it', () => {
  const block = () => blockFor(EVENING);

  /** A translucent glass value, composited over the canvas it actually sits on. */
  function resolvedGlass(name: string): Rgb {
    const { rgb, alpha } = parseRgba(declaration(block(), name));
    return composite(rgb, alpha, tiers(EVENING)[0]);
  }

  it('a modal is the TOP of the stack, above cards and above chrome', () => {
    const overlay = luminance(resolvedGlass('--ml-glass-overlay-bg'));
    const chrome = luminance(resolvedGlass('--ml-glass-chrome-bg'));
    const surface = luminance(resolvedGlass('--ml-glass-surface-bg'));
    // This is the exact inversion that shipped: overlay 0.94%, chrome 0.95%,
    // surface 1.06%, card 1.18%. The modal was the most recessed thing shown.
    expect(overlay, 'a modal must not render below the cards behind it').toBeGreaterThan(surface);
    expect(overlay, 'a modal must not render below the nav chrome').toBeGreaterThan(chrome);
    expect(chrome, 'nav chrome must not render below the cards it floats over').toBeGreaterThan(
      surface,
    );
  });

  it('the card tint lands on tier 1 rather than hugging the canvas', () => {
    const { rgb, alpha } = parseRgba(declaration(block(), '--ml-color-surface-card'));
    const t = tiers(EVENING);
    const card = luminance(composite(rgb, alpha, t[0]));
    // Within half a step of tier 1 in either direction.
    const halfStep = (luminance(t[1]) - luminance(t[0])) / 2;
    expect(Math.abs(card - luminance(t[1])), 'surface-card has drifted off tier 1').toBeLessThan(
      halfStep,
    );
  });

  it('the solid fallbacks are the tiers themselves, so no-backdrop-filter keeps the order', () => {
    const b = block();
    expect(declaration(b, '--ml-glass-surface-bg-solid')).toContain('--ml-elev-1');
    expect(declaration(b, '--ml-glass-chrome-bg-solid')).toContain('--ml-elev-2');
    expect(declaration(b, '--ml-glass-overlay-bg-solid')).toContain('--ml-elev-3');
  });
});

describe('ink and accents survive the BRIGHTEST tier, not just the canvas', () => {
  /**
   * The failure this guards is subtle and it is the one the re-grade created:
   * raising a surface raises the ground its text has to beat. A token measured
   * only against `--ml-elev-0` looks comfortable on the page and lands under
   * the floor inside a modal.
   */
  const AA_BODY = 4.5;

  it('text-primary and text-muted clear AA on every tier', () => {
    const b = blockFor(EVENING);
    const t = tiers(EVENING);
    for (const name of ['--ml-color-text-primary', '--ml-color-text-muted']) {
      const ink = parseHex(declaration(b, name));
      t.forEach((tier, i) => {
        expect(contrast(ink, tier), `${name} on --ml-elev-${i}`).toBeGreaterThanOrEqual(AA_BODY);
      });
    }
  });

  it('every workspace accent and status hue clears AA on every tier', () => {
    const b = blockFor(EVENING);
    const t = tiers(EVENING);
    const names = [
      '--ml-color-accent-gold',
      '--ml-accent-events',
      '--ml-accent-donors',
      '--ml-color-success',
      '--ml-color-warning',
      '--ml-color-danger',
      '--ml-color-info',
    ];
    for (const name of names) {
      const ink = parseHex(declaration(b, name));
      t.forEach((tier, i) => {
        expect(contrast(ink, tier), `${name} on --ml-elev-${i}`).toBeGreaterThanOrEqual(AA_BODY);
      });
    }
  });

  it('no tier is pure black; body ink is pure white by night and pure black by day (DR-004/A1)', () => {
    // A pure black TIER is still the OLED failure DR-004 names: groundless
    // black belongs to system backgrounds, never to a content surface.
    for (const tier of tiers(EVENING)) {
      expect(tier.join(','), 'a tier is pure black').not.toBe('0,0,0');
    }
    // Body ink is the amended half. DR-004/A1 (2026-10-29) allows pure white
    // ink on the evening ladder and pure black on the morning paper, because
    // Dishant asked for text that is easier to read and the ladder is warm,
    // not flat black. The values are pinned so a quiet drift back is caught.
    expect(
      parseHex(declaration(blockFor(EVENING), '--ml-color-text-primary')).join(','),
      'evening body ink is pure white',
    ).toBe('255,255,255');
    expect(
      parseHex(declaration(blockFor(MORNING), '--ml-color-text-primary')).join(','),
      'morning body ink is pure black',
    ).toBe('0,0,0');
    // Muted ink is still a step inside the range in both scenes.
    expect(
      parseHex(declaration(blockFor(EVENING), '--ml-color-text-muted')).join(','),
      'evening muted ink is pure white',
    ).not.toBe('255,255,255');
    expect(
      parseHex(declaration(blockFor(MORNING), '--ml-color-text-muted')).join(','),
      'morning muted ink is pure black',
    ).not.toBe('0,0,0');
  });
});
