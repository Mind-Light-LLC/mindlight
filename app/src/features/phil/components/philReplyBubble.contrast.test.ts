import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phil's reply bubbles (2026-11-16): every ink the bubble thread paints is held
 * to 4.5:1 on the fill it sits on, in both scenes. The pairs are read straight
 * out of the stylesheets, the way the cascade resolves them, so a token edit
 * that drops a pair under AA fails here instead of in a screenshot review:
 *   - the bubble's ink and muted text on its grey fill
 *   - the action card's "needs your OK" badge
 *   - the action card's dark Approve button
 */

const BUBBLE_CSS = readFileSync(
  path.join(__dirname, 'phil-chat-messages', 'philReplyBubble.module.css'),
  'utf8',
);
const CARD_CSS = readFileSync(path.join(__dirname, 'blocks', 'philActionCard.module.css'), 'utf8');

type Rgb = [number, number, number];
type Tokens = Record<string, string>;
type Scene = 'morning' | 'evening';

const evening = (selector: string) =>
  `:global([data-ml-scene='evening']) ${selector},\n:global([data-isl-scene='evening']) ${selector} {`;

/** The custom properties declared by the rule that starts with `head`. */
function rule(css: string, head: string): Tokens {
  const at = css.indexOf(head);
  if (at < 0) throw new Error(`no rule for ${head}`);
  const open = css.indexOf('{', at);
  const body = css.slice(open + 1, css.indexOf('}', open));
  const pairs = [...body.matchAll(/(--[a-z-]+):\s*([^;]+);/g)];
  return Object.fromEntries(pairs.map((m) => [m[1], m[2].trim()]));
}

function resolve(css: string, selector: string, scene: Scene): Tokens {
  const base = rule(css, `\n${selector} {`);
  return scene === 'morning' ? base : { ...base, ...rule(css, evening(selector)) };
}

function parseHex(value: string | undefined): Rgb {
  const hex = value?.match(/^#([0-9a-f]{6})$/i);
  if (!hex) throw new Error(`expected a solid hex colour, got ${value}`);
  const n = parseInt(hex[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: string | undefined, b: string | undefined): number {
  const [hi, lo] = [luminance(parseHex(a)), luminance(parseHex(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const fillLuminance = (scene: Scene) =>
  luminance(parseHex(resolve(BUBBLE_CSS, '.bubble', scene)['--phil-bubble-fill']));

describe.each(['morning', 'evening'] as const)('Phil’s reply in the %s scene', (scene) => {
  it('keeps the bubble’s words at 4.5:1 on its fill', () => {
    const t = resolve(BUBBLE_CSS, '.bubble', scene);
    expect(ratio(t['--phil-bubble-ink'], t['--phil-bubble-fill'])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps muted text inside the bubble at 4.5:1', () => {
    const t = resolve(BUBBLE_CSS, '.bubble', scene);
    expect(ratio(t['--phil-bubble-muted'], t['--phil-bubble-fill'])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the needs-your-OK badge at 4.5:1', () => {
    const t = resolve(CARD_CSS, ".card[data-state='staged'] .lock", scene);
    expect(ratio(t['--phil-ok-ink'], t['--phil-ok-fill'])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the Approve button’s label at 4.5:1', () => {
    const t = resolve(CARD_CSS, '.controls', scene);
    expect(
      ratio(t['--ml-glass-button-gold-ink'], t['--ml-glass-button-gold-bg']),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the bubble’s scenes', () => {
  it('re-points the page ink inside the bubble so markdown paints on the fill', () => {
    const t = rule(BUBBLE_CSS, '\n.bubble {');
    expect(t['--ml-color-text-primary']).toBe('var(--phil-bubble-ink)');
    expect(t['--ml-color-text-muted']).toBe('var(--phil-bubble-muted)');
  });

  it('paints a light bubble by day and a dark one at night', () => {
    expect(fillLuminance('morning')).toBeGreaterThan(0.75);
    expect(fillLuminance('evening')).toBeLessThan(0.05);
  });
});
