/**
 * The PUBLISHING half of the workspace-accent contract.
 *
 * `selectSkin` proves a dropdown READS `--ml-workspace-accent(-ink)`. That is
 * worth nothing on its own: a consumer reading a variable nobody sets is exactly
 * the shape of bug where a select silently keeps brand gold and every test still
 * passes. These pin the other end.
 */
import { describe, it, expect } from 'vitest';
import { DASHBOARD_TAB_ACCENTS } from './navigation';
import { EVENING_INK_ACCENT_PCT, workspaceAccentVars } from './workspaceAccentVars';

/** WCAG relative luminance / contrast, so the 4.5:1 claims are measured here too. */
const srgb = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const lum = ({ r, g, b }: { r: number; g: number; b: number }) =>
  0.2126 * srgb(r / 255) + 0.7152 * srgb(g / 255) + 0.0722 * srgb(b / 255);
const contrast = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) =>
  (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const hex = (h: string) => ({
  r: parseInt(h.slice(1, 3), 16),
  g: parseInt(h.slice(3, 5), 16),
  b: parseInt(h.slice(5, 7), 16),
});
const mix = (
  fg: { r: number; g: number; b: number },
  alpha: number,
  bg: { r: number; g: number; b: number },
) => ({
  r: fg.r * alpha + bg.r * (1 - alpha),
  g: fg.g * alpha + bg.g * (1 - alpha),
  b: fg.b * alpha + bg.b * (1 - alpha),
});

describe('workspaceAccentVars', () => {
  it('publishes the active tab accent as the fill variable', () => {
    expect(workspaceAccentVars('programs', 'morning')['--ml-workspace-accent']).toBe('#059669');
    expect(workspaceAccentVars('grants', 'morning')['--ml-workspace-accent']).toBe('#9B59B6');
    expect(workspaceAccentVars('donors', 'morning')['--ml-workspace-accent']).toBe('#db2777');
  });

  it('resolves a compound tab id to its root workspace', () => {
    // `financials:spending` is a real activeTab value. Without the split it
    // misses the map entirely and every select on the tab silently goes gold.
    expect(workspaceAccentVars('financials:spending', 'morning')['--ml-workspace-accent']).toBe(
      DASHBOARD_TAB_ACCENTS.financials,
    );
  });

  it('falls back to brand gold for a tab with no mapped accent', () => {
    expect(workspaceAccentVars('not-a-tab', 'morning')['--ml-workspace-accent']).toBe('#D4AF37');
  });

  it('leaves the ink alone in the morning arm', () => {
    const vars = workspaceAccentVars('programs', 'morning');
    expect(vars['--ml-workspace-accent-ink']).toBe(vars['--ml-workspace-accent']);
  });

  it('lifts the ink toward white in the evening arm, and only the ink', () => {
    const vars = workspaceAccentVars('campaigns', 'evening');
    // The FILL must not move: a 14% wash carries no text, and lifting it would
    // dilute the tint for no contrast gain.
    expect(vars['--ml-workspace-accent']).toBe('#2563EB');
    expect(vars['--ml-workspace-accent-ink']).toBe(
      `color-mix(in srgb, #2563EB ${EVENING_INK_ACCENT_PCT}%, #ffffff)`,
    );
  });

  /**
   * The reason the constant is 70 and not a round 100 or 50. This is the check
   * that fails if someone "simplifies" the evening arm away, or adds a workspace
   * accent too dark to use as text on the evening ground.
   */
  it('keeps every workspace accent above 4.5:1 as evening text on its own fill', () => {
    // Measured from the live evening arm: page ground and the elevated menu over it.
    const eveningGround = { r: 12, g: 14, b: 18 };
    const menuGround = mix({ r: 17, g: 20, b: 27 }, 0.92, eveningGround);

    for (const [tab, accentHex] of Object.entries(DASHBOARD_TAB_ACCENTS)) {
      const ink = mix(hex(accentHex), EVENING_INK_ACCENT_PCT / 100, { r: 255, g: 255, b: 255 });
      // The two grounds accent text actually lands on: the open trigger's 14%
      // fill over the page, and the selected option's 14% fill over the menu.
      const onTrigger = contrast(ink, mix(hex(accentHex), 0.14, eveningGround));
      const onOption = contrast(ink, mix(hex(accentHex), 0.14, menuGround));
      expect(
        Math.min(onTrigger, onOption),
        `${tab} (${accentHex}) evening accent text`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('would FAIL the floor without the lift, which is why the evening arm exists', () => {
    // Guards the guard: if this ever passes, the contrast test above has stopped
    // proving anything and the evening branch could be deleted unnoticed.
    const eveningGround = { r: 12, g: 14, b: 18 };
    const unlifted = hex(DASHBOARD_TAB_ACCENTS.campaigns);
    expect(contrast(unlifted, mix(unlifted, 0.14, eveningGround))).toBeLessThan(4.5);
  });
});
