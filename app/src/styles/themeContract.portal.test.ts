import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Portals could not be themed at all.
 *
 * `data-ml-scene` sat on the DashboardFrame div and `data-scene-native` on the
 * content surface inside it. Anything rendered with createPortal into
 * `document.body` is a sibling of the frame, not a descendant, so it matched
 * NEITHER selector and every `var(--ml-color-*, <light literal>)` inside it
 * resolved to the literal. A portaled modal or toast was permanently light.
 *
 * Two changes fix it, and both have to hold or the fix is silently half-done:
 * DashboardFrame mirrors the scene onto `documentElement`, and theme-contract.css
 * gives `:root[data-ml-scene=...]` the same token set. These assert the CSS half
 * and the stamping half, because either one alone looks like it works.
 */

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const css = read('src/styles/theme-contract.css');
const frame = read('src/features/dashboard/v2/DashboardFrame/DashboardFrame.tsx');

/** Declaration block for a selector, so each scope is asserted on its own. */
function blockFor(selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `selector not found: ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf('{', at);
  return css.slice(open, css.indexOf('}', open));
}

describe('the scene reaches the document root', () => {
  it('both scenes apply at :root, not only inside data-scene-native', () => {
    expect(css).toContain(":root[data-ml-scene='evening']");
    expect(css).toContain(":root[data-ml-scene='morning']");
  });

  it('the :root arm carries the SAME tokens as the scene-native arm', () => {
    // They are one rule with two selectors, so this is really a guard against
    // someone splitting them later and letting the two drift.
    const at = css.indexOf(":root[data-ml-scene='evening']");
    const selectorList = css.slice(at, css.indexOf('{', at));
    // One rule, two selectors: the scene-native arm must sit in the same list,
    // which is what makes "same tokens" structural rather than copy-pasted.
    expect(selectorList).toContain("[data-ml-scene='evening'] [data-scene-native='true']");

    const block = blockFor(":root[data-ml-scene='evening']");
    expect(block).toContain('--ml-color-surface-card:');
    expect(block).toContain('--ml-color-bg-app:');
    expect(block).toContain('--ml-color-text-primary:');
  });

  it('evening at :root is genuinely dark, so a portal is not light by default', () => {
    const block = blockFor(":root[data-ml-scene='evening']");
    expect(block).toContain('color-scheme: dark');
  });
});

describe('DashboardFrame stamps the scene on documentElement', () => {
  it('sets data-ml-scene on the document root', () => {
    expect(frame).toContain('document.documentElement');
    expect(frame).toMatch(/setAttribute\('data-ml-scene'/);
  });

  it('restores the previous value on unmount', () => {
    // Without cleanup the evening palette outlives the dashboard and leaks onto
    // whatever renders next, which for this app includes public marketing pages.
    expect(frame).toMatch(/removeAttribute\('data-ml-scene'\)/);
  });
});

describe('the two switches are one switch', () => {
  it('DashboardFrame aligns data-theme with the scene', () => {
    // The actual user-visible bug. `data-theme` is owned by ThemeContext and
    // NOTHING in the UI calls its toggle, so it sat frozen at 'light'. The only
    // switch a user can press is the scene toggle. And
    // :root[data-theme='light'][data-skin='default'] is specificity 0,3,0 against
    // the scene arm's 0,2,0, so it WON for --ml-color-text-primary and
    // --ml-color-bg-app. Pressing the scene toggle flipped the tiles and left the
    // text and page background stuck light.
    expect(frame).toMatch(/setThemeMode\?\.\(\s*mlScene === 'evening' \? 'dark' : 'light'\s*\)/);
  });

  it('goes through ThemeContext rather than writing data-theme directly', () => {
    // React runs child effects BEFORE parent ones, so a direct attribute write
    // here is overwritten by ThemeProvider on a direct /dashboard load and only
    // looks right after a later scene change. One writer, no race.
    expect(frame).toContain('useThemeOptional');
    expect(frame).not.toMatch(/setAttribute\('data-theme'/);
  });

  it('returns the theme to light on unmount, keeping marketing light', () => {
    expect(frame).toMatch(/setThemeMode\?\.\('light'\)/);
  });
});
