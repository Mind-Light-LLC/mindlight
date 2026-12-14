import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * `--ml-color-surface-card` is consumed by ~92 files, every one of them as
 * `var(--ml-color-surface-card, #ffffff)`. That fallback is the trap: if the
 * variable is ever undefined for a subtree, nothing errors and nothing looks
 * broken in the morning scene. Every card just quietly goes white, which is
 * exactly the "some tiles stay a specific colour in dark mode" report.
 *
 * The variable is defined in exactly two places, both scoped to a scene inside
 * a `data-scene-native` subtree. These pin that, so the definitions cannot be
 * removed or renamed without a failing test rather than a white workspace.
 */

// Resolved off the repo root, not import.meta.url: the jsdom environment does
// not give this module a file: URL.
const css = readFileSync(resolve(process.cwd(), 'src/styles/theme-contract.css'), 'utf8');

/** The declaration block for a selector, so we assert per scope and not globally. */
function blockFor(selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `selector not found: ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open, close);
}

describe('--ml-color-surface-card is defined for both scenes', () => {
  it('resolves to a dark fill in the evening scene', () => {
    const block = blockFor("[data-ml-scene='evening'] [data-scene-native='true']");
    expect(block).toContain('--ml-color-surface-card:');
    // A translucent warm white over the gold-black ground, NOT an opaque light
    // card. An opaque value here is the regression this guards.
    expect(block).toMatch(/--ml-color-surface-card:\s*rgba\(/);
  });

  it('resolves to a light fill in the morning scene', () => {
    const block = blockFor("[data-ml-scene='morning'] [data-scene-native='true']");
    expect(block).toContain('--ml-color-surface-card:');
    // Since 2026-08-25 this points at the elevation ladder rather than
    // restating a hex, so the assertion FOLLOWS the indirection instead of
    // banning it: one hop to `--ml-elev-N`, which must itself be a light hex in
    // this block. Refusing the hop would have made the ladder untestable and
    // pushed the value back to a copy that can drift from the tier it means.
    const value = /--ml-color-surface-card:\s*([^;]+);/.exec(block)?.[1]?.trim() ?? '';
    const tier = /var\(\s*(--ml-elev-\d)\s*\)/.exec(value)?.[1];
    // Resolved inside THIS block, not via blockFor: every scene declares the
    // same four tier names, so a document-wide lookup would find the evening
    // arm's value and report the morning card as near-black.
    const resolved = tier
      ? (new RegExp(`${tier}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1] ?? '')
      : value;
    expect(resolved, `morning surface-card resolved to "${resolved}"`).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('gives the two scenes different values, or the switch does nothing', () => {
    const read = (sel: string) =>
      /--ml-color-surface-card:\s*([^;]+);/.exec(blockFor(sel))?.[1]?.trim();
    const evening = read("[data-ml-scene='evening'] [data-scene-native='true']");
    const morning = read("[data-ml-scene='morning'] [data-scene-native='true']");
    expect(evening).toBeTruthy();
    expect(morning).toBeTruthy();
    expect(evening).not.toBe(morning);
  });

  it('defines --ml-color-scrim for both scenes too', () => {
    // Same silent-fallback trap as surface-card: consumed as
    // var(--ml-color-scrim, rgba(0,0,0,0.5)), so an undefined variable would
    // quietly hand every modal a flat black scrim instead of erroring.
    const read = (sel: string) => /--ml-color-scrim:\s*([^;]+);/.exec(blockFor(sel))?.[1]?.trim();
    const evening = read("[data-ml-scene='evening'] [data-scene-native='true']");
    const morning = read("[data-ml-scene='morning'] [data-scene-native='true']");
    expect(evening).toBeTruthy();
    expect(morning).toBeTruthy();
    expect(evening).not.toBe(morning);
  });
});
