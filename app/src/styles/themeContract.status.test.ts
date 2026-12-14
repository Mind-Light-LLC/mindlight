import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Pins the status hues the way themeContract.surfaceCard.test.ts pins the card.
 *
 * The failure this guards against is specific and has already happened once in
 * this file: --ml-color-surface-card is declared ONLY inside
 * [data-ml-scene] [data-scene-native], so it evaluates to nothing on any surface
 * outside the dashboard, and ~92 consumers quietly paint their hardcoded #fff
 * fallback instead. Nothing errors and nothing looks wrong in the morning scene.
 *
 * Status hues cannot afford that, because they render on PUBLIC pages too: the
 * guest RSVP form is a danger-red consumer and lives outside the dashboard
 * entirely. So each one must be declared at bare :root, not only per scene.
 */
const css = readFileSync(resolve(process.cwd(), 'src/styles/theme-contract.css'), 'utf8');

const STATUS = ['success', 'warning', 'danger', 'info'] as const;

/** The bare `:root {` block, up to its closing brace. */
function rootBlock(source: string): string {
  const start = source.indexOf(':root {');
  expect(start, 'theme-contract.css must declare a bare :root block').toBeGreaterThan(-1);
  return source.slice(start, source.indexOf('\n}', start));
}

describe('theme contract: status hues', () => {
  const root = rootBlock(css);

  for (const name of STATUS) {
    it(`--ml-color-${name} is declared at bare :root, so it resolves outside the dashboard`, () => {
      expect(root).toContain(`--ml-color-${name}:`);
    });

    it(`--ml-color-${name}-ink is declared at bare :root`, () => {
      expect(root).toContain(`--ml-color-${name}-ink:`);
    });

    it(`--ml-color-${name} is overridden in both scenes`, () => {
      const declarations = css.match(new RegExp(`--ml-color-${name}:`, 'g')) ?? [];
      // bare :root + evening + morning
      expect(declarations.length).toBe(3);
    });
  }

  it('no status hue falls back to a bare hex at a call site', () => {
    // A var(--ml-color-danger, #c0392b) would reintroduce the exact drift these
    // tokens replaced, so the contract is the token alone.
    expect(css).not.toMatch(/var\(--ml-color-(success|warning|danger|info)\s*,/);
  });
});

describe('surface-card ground', () => {
  it('--ml-color-surface-card is declared at bare :root (D1.5, 2026-09-02) and overridden in both scenes', () => {
    const root = rootBlock(css);
    expect(root).toContain('--ml-color-surface-card:');
    const declarations = css.match(/--ml-color-surface-card:/g) ?? [];
    expect(declarations.length).toBe(3);
  });
});
