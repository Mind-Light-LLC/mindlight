import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * DR-002/A5 (2026-11-12): the person's own bubble comes in three tones, chosen
 * under Settings > Appearance, and each paints itself from
 * philComposer.module.css in both scenes. This reads those rules straight out
 * of the stylesheet and resolves them the way the cascade does, so a token edit
 * that drops a pair under 4.5:1, makes two tones look alike, or puts the
 * default back on solid ink fails here instead of in a screenshot review.
 */

const CSS = readFileSync(path.join(__dirname, 'philComposer.module.css'), 'utf8');

type Rgba = [number, number, number, number];
type Tokens = Record<string, string>;
type Tone = 'warm' | 'paper' | 'solid';
type Scene = 'morning' | 'evening';

const TONES: Tone[] = ['warm', 'paper', 'solid'];
const EVENING_PAGE = ":global([data-ml-scene='evening']) .userBubble";

/** The --bubble-* declarations of the rule whose selector list holds `selector`. */
function rule(selector: string): Tokens {
  const at = [`${selector} {`, `${selector},`].map((s) => CSS.indexOf(s)).find((i) => i >= 0);
  if (at === undefined) throw new Error(`no rule for ${selector}`);
  const body = CSS.slice(CSS.indexOf('{', at) + 1, CSS.indexOf('}', at));
  const pairs = [...body.matchAll(/(--bubble-[a-z-]+):\s*([^;]+);/g)];
  return Object.fromEntries(pairs.map((m) => [m[1], m[2].trim()]));
}

function toneSuffix(tone: Tone): string {
  return tone === 'warm' ? '' : `[data-tone='${tone}']`;
}

/** Base, then tone, then the evening base, then the evening tone: the cascade's order. */
function resolve(tone: Tone, scene: Scene): Tokens {
  const layers = [rule('\n.userBubble')];
  if (tone !== 'warm') layers.push(rule(`\n.userBubble${toneSuffix(tone)}`));
  if (scene === 'evening') {
    layers.push(rule(EVENING_PAGE));
    if (tone !== 'warm') layers.push(rule(`${EVENING_PAGE}${toneSuffix(tone)}`));
  }
  return Object.assign({}, ...layers) as Tokens;
}

function parseColor(value: string | undefined): Rgba {
  if (!value) throw new Error('missing colour');
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  if (!rgba) throw new Error(`unparsed colour ${value}`);
  const [r, g, b, a = '1'] = rgba[1].split(',').map((p) => p.trim());
  return [Number(r), Number(g), Number(b), Number(a)];
}

function over(fg: Rgba, bg: Rgba): Rgba {
  const a = fg[3];
  return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(['morning', 'evening'] as const)('the user bubble in the %s scene', (scene) => {
  it.each(TONES)('%s keeps its words at 4.5:1 on its fill', (tone) => {
    const tokens = resolve(tone, scene);
    const fill = parseColor(tokens['--bubble-fill']);
    expect(ratio(parseColor(tokens['--bubble-ink']), fill)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(TONES)('%s keeps a /skill chip at 4.5:1 inside the bubble', (tone) => {
    const tokens = resolve(tone, scene);
    const chip = over(
      parseColor(tokens['--bubble-chip-fill']),
      parseColor(tokens['--bubble-fill']),
    );
    expect(ratio(parseColor(tokens['--bubble-chip-ink']), chip)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the three tones apart', () => {
    const fills = TONES.map((tone) => resolve(tone, scene)['--bubble-fill']);
    expect(new Set(fills).size).toBe(TONES.length);
  });
});

describe('the default tone', () => {
  it('is a light tint in the morning, not the solid ink it replaced', () => {
    expect(luminance(parseColor(resolve('warm', 'morning')['--bubble-fill']))).toBeGreaterThan(
      0.75,
    );
    expect(luminance(parseColor(resolve('solid', 'morning')['--bubble-fill']))).toBeLessThan(0.05);
  });

  it('paints the island sheet and Phil’s own page alike at night', () => {
    for (const tone of TONES) {
      const page = `${EVENING_PAGE}${toneSuffix(tone)}`;
      expect(CSS).toContain(`${page},\n${page.replace('data-ml-scene', 'data-isl-scene')}`);
    }
  });
});
