import { describe, it, expect } from 'vitest';
import { LIGHT_CARD, STATUS_TINTS, type ConnectPalette } from './connectFieldTheme';

/**
 * These guard the defect class directly, not its symptom.
 *
 * There is one palette because every connect card is white, in every theme. The
 * `THEMED_CARD` half of this file went with `LGLConnect`'s glass card on
 * 2026-08-17; the assertions kept below are the ones that still bite.
 *
 * What shipped was a field on `Modal`'s `default` card (hardcoded `#ffffff` in
 * every theme) filling itself from `var(--ml-glass-surface-bg)`, which in the
 * evening arm is `rgba(40, 34, 22, 0.5)`. The composite was a mid grey with pale
 * text on it. The rule that prevents a repeat is not "use these hex codes", it is:
 *
 *   a palette for a theme-pinned card must not resolve through a theme arm,
 *   and a palette for a theme-following card must.
 *
 * So that is what is asserted, which leaves the actual colours free to change.
 */

const SURFACE_KEYS = [
  'cardFill',
  'cardBorder',
  'headingInk',
  'fieldFill',
  'ink',
  'labelInk',
  'mutedInk',
  'iconInk',
  'fieldBorder',
  'disabledFill',
  'disabledInk',
  'panelFill',
  'panelBorder',
  'stepInk',
  'pathFill',
  'pathInk',
  'dangerInk',
  'successInk',
] as const satisfies readonly (keyof ConnectPalette)[];

describe('LIGHT_CARD', () => {
  it('paints the same card the Modal does, so the two are indistinguishable', () => {
    // modalStyles.ts VARIANTS.default. A form that paints its own card has to
    // match the one it would otherwise have been handed.
    expect(LIGHT_CARD.cardFill).toBe('#ffffff');
  });

  it('never resolves a colour through a theme arm', () => {
    // The card it renders on does not follow the arm, so a token here is a value
    // from one arm composited onto a surface pinned to the other.
    for (const key of SURFACE_KEYS) {
      expect(LIGHT_CARD[key], `${key} reads a CSS variable`).not.toMatch(/var\(--/);
    }
  });

  it('is fully specified, including the placeholder class', () => {
    // The placeholder had no colour at all, so the browser default sat on a fill
    // it was never chosen against. It cannot be set inline, hence the class.
    for (const key of SURFACE_KEYS) {
      expect(LIGHT_CARD[key].trim().length).toBeGreaterThan(0);
    }
    expect(LIGHT_CARD.fieldClass).toBe('ml-connect-field');
  });

  it('does not paint disabled-button ink the same as its fill', () => {
    // "Connect Neon CRM" on the disabled button was the least readable thing on
    // the screen, and it is the control a stuck person looks at longest.
    expect(LIGHT_CARD.disabledInk).not.toBe(LIGHT_CARD.disabledFill);
  });
});

describe('STATUS_TINTS', () => {
  it('are translucent, which is what makes them safe on either card', () => {
    // A 6%-alpha fill composites over whatever card is behind it, so the notice
    // boxes need no per-card answer. An opaque value here would silently pick one
    // card and be wrong on the other, which is the bug this module exists to stop.
    for (const [name, value] of Object.entries(STATUS_TINTS)) {
      expect(value, `${name} is not translucent`).toMatch(/^rgba\([^)]+,\s*0?\.\d+\)$/);
    }
  });

  it('are shared rather than duplicated per palette', () => {
    // Both forms read the same object. Two copies is how the alert box in one
    // drifts from the alert box in the other.
    expect(Object.keys(STATUS_TINTS).sort()).toEqual([
      'dangerBorder',
      'dangerFill',
      'successBorder',
      'successFill',
    ]);
  });
});
