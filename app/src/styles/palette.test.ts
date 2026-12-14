import { describe, it, expect } from 'vitest';
import {
  ink,
  surface,
  line,
  semantic,
  brand,
  workspaceAccent,
  tint,
  CANONICAL_HEXES,
  LIVE_HEXES,
} from './palette';
import { colors, DEPRECATED_COLOR_ALIASES } from './tokens';
import manifest from '../../config/design/design-system.manifest.json';

/** Perceptual-ish distance, the same one the token analysis clustered on. */
function distance(a: string, b: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  return Math.sqrt(
    (2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2,
  );
}

describe('the canonical palette', () => {
  it('is small enough to hold in your head', () => {
    // The whole point. The set it replaces had 67 names for 45 distinct hues.
    // Counts the LIVE palette: a deprecated value still backing a legacy alias
    // is not something anybody has to remember when designing a screen.
    //
    // 29 -> 30 on 2026-08-10, for exactly one new hue. The workspace roster grew
    // from 6 to 12 and five of the six newcomers reuse a hue the palette already
    // had; only `verification` needed one of its own, because every existing
    // colour sat closer than 60 to another accent. LIVE_HEXES is deduped now, so
    // this number counts distinct colours rather than entries.
    expect(LIVE_HEXES.length).toBeLessThanOrEqual(30);
  });

  it('has no duplicate entries, so the count above means what it says', () => {
    expect(LIVE_HEXES.length).toBe(new Set(LIVE_HEXES).size);
  });

  it('spells every value as a lowercase six-digit hex, so comparison is exact', () => {
    for (const hex of CANONICAL_HEXES) {
      expect(hex, hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  // The defect this file exists to end: two names, one colour, chosen by
  // whoever typed first.
  it('carries no two near-identical hues within a ramp', () => {
    // `surface` is deliberately excluded. Adjacent surfaces MUST be nearly
    // identical (#ffffff on #fafafa is 15 apart) because that near-sameness is
    // what makes elevation read without a shadow. Everywhere else, two similar
    // hues means somebody guessed.
    const ramps: Array<[string, Record<string, string>]> = [
      ['ink', ink],
      ['semantic', semantic],
      ['brand', brand],
      ['workspaceAccent', workspaceAccent],
    ];
    // Home, Phil and Settings are deliberately the same brand gold: each is the
    // brand speaking as itself, not a workspace with an identity of its own.
    // They are named individually rather than weakening the threshold for
    // everybody, which means a fourth gold surface has to be added here on
    // purpose instead of arriving unnoticed.
    const INTENDED_REPEATS = new Set([
      'workspaceAccent.home+workspaceAccent.phil',
      'workspaceAccent.home+workspaceAccent.settings',
      'workspaceAccent.phil+workspaceAccent.settings',
    ]);
    for (const [name, ramp] of ramps) {
      const entries = Object.entries(ramp);
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const pair = [`${name}.${entries[i][0]}`, `${name}.${entries[j][0]}`].sort().join('+');
          if (INTENDED_REPEATS.has(pair)) continue;
          const d = distance(entries[i][1], entries[j][1]);
          expect(
            d,
            `${name}.${entries[i][0]} and ${name}.${entries[j][0]} are the same colour`,
          ).toBeGreaterThan(18);
        }
      }
    }
  });

  it('gives every workspace a distinguishable accent', () => {
    const accents = Object.entries(workspaceAccent);
    for (let i = 0; i < accents.length; i++) {
      for (let j = i + 1; j < accents.length; j++) {
        // financials and programs are deliberately both green, and home, phil
        // and settings are deliberately all the brand gold. Everything else
        // must be tellable apart at a glance.
        const GOLD_CHROME = new Set(['home', 'phil', 'settings']);
        const pair = [accents[i][0], accents[j][0]].sort().join('+');
        if (pair === 'financials+programs') continue;
        if (GOLD_CHROME.has(accents[i][0]) && GOLD_CHROME.has(accents[j][0])) continue;
        expect(distance(accents[i][1], accents[j][1]), pair).toBeGreaterThan(60);
      }
    }
  });

  it('agrees with the accent the design gate enforces', () => {
    for (const [id, ws] of Object.entries(
      manifest.workspaces as Record<string, { accent: string }>,
    )) {
      const fromPalette = (workspaceAccent as Record<string, string>)[id];
      expect(fromPalette, `no palette accent for ${id}`).toBeDefined();
      expect(fromPalette.toLowerCase(), `${id} accent drifted between palette and manifest`).toBe(
        ws.accent.toLowerCase(),
      );
    }
  });

  it('darkens monotonically down the ink ramp', () => {
    const steps = [300, 400, 500, 600, 700, 800, 900] as const;
    const luminance = (h: string) =>
      [1, 3, 5].reduce((n, i) => n + parseInt(h.slice(i, i + 2), 16), 0);
    for (let i = 1; i < steps.length; i++) {
      expect(
        luminance(ink[steps[i]]),
        `ink[${steps[i]}] is not darker than ink[${steps[i - 1]}]`,
      ).toBeLessThan(luminance(ink[steps[i - 1]]));
    }
  });
});

describe('tint', () => {
  it('turns any hue into a translucent version of itself', () => {
    expect(tint('#22c55e', 0.12)).toBe('rgba(34, 197, 94, 0.12)');
    expect(tint('#d4af37', 0.15)).toBe('rgba(212, 175, 55, 0.15)');
  });

  it('accepts shorthand', () => {
    expect(tint('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
  });

  // The fixed ladders it replaces have to keep producing byte-identical values,
  // or this is a repaint of every glass surface rather than a refactor.
  it('reproduces the fixed ladders it replaces, exactly', () => {
    expect(colors.successTint08).toBe('rgba(34, 197, 94, 0.08)');
    expect(colors.successTint25).toBe('rgba(34, 197, 94, 0.25)');
    expect(colors.goldTint10).toBe('rgba(212, 175, 55, 0.1)');
    expect(colors.goldTint30).toBe('rgba(212, 175, 55, 0.3)');
  });
});

describe('the legacy surface', () => {
  it('still answers to every name it ever answered to', () => {
    for (const name of Object.keys(DEPRECATED_COLOR_ALIASES)) {
      expect(colors, `colors.${name} disappeared`).toHaveProperty(name);
      expect((colors as Record<string, string>)[name]).toBeTruthy();
    }
  });

  it('documents every legacy name, so the record cannot rot', () => {
    const undocumented = Object.keys(colors).filter(
      (k) => !(k in DEPRECATED_COLOR_ALIASES) && !/Tint|overlay|Overlay/i.test(k),
    );
    expect(
      undocumented,
      `add these to DEPRECATED_COLOR_ALIASES: ${undocumented.join(', ')}`,
    ).toEqual([]);
  });

  it('resolves every legacy name to a canonical value, never a stray hex', () => {
    const canonical = new Set(CANONICAL_HEXES);
    for (const [name, value] of Object.entries(colors)) {
      if (!value.startsWith('#')) continue; // tints and overlays are rgba
      expect(
        canonical.has(value),
        `colors.${name} = ${value} is not in the canonical palette`,
      ).toBe(true);
    }
  });

  // Four hues moved. Every one of them must be declared, so a reviewer can see
  // the full visual blast radius without diffing pixels.
  it('declares what shifted and what did not', () => {
    const shifted = Object.entries(DEPRECATED_COLOR_ALIASES).filter(([, v]) => v.shifted);
    expect(shifted.length).toBeGreaterThan(0);
    for (const [name, entry] of shifted) {
      expect(entry.shifted, `${name} says it shifted but does not say from what`).toMatch(
        /#[0-9a-f]{6} -> #[0-9a-f]{6}/,
      );
    }
  });

  it('keeps the most-used legacy names pixel-identical', () => {
    // These five cover more than half of every token usage in the codebase.
    expect(colors.textPrimary).toBe('#1a1a1a');
    expect(colors.textTertiary).toBe('#888888');
    expect(colors.textSecondary).toBe('#666666');
    expect(colors.white).toBe('#ffffff');
    expect(colors.successDark).toBe('#059669');
  });

  it('separates the Events accent from the legacy orange it used to share', () => {
    // Events moved to vermilion; colors.orange resolves to semantic.warningDeep
    // so COLORS.WARN and warning markers stay independent of the Events accent.
    expect(colors.orange).toBe(semantic.warningDeep);
    expect(workspaceAccent.events).toBe('#f4703a');
    expect(workspaceAccent.events).not.toBe(colors.orange);
  });

  it('still exposes the line tokens through the overlay names that borders use', () => {
    expect(colors.overlay4).toBe(line.faint);
    expect(colors.overlay8).toBe(line.base);
    expect(colors.lightOverlay10).toBe(line.onDark);
  });
});
