import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * DR-002/A4 (Phil 3.5): the island sheet is translucent glass, so its text is
 * measured against the glass COMPOSITED over the scrimmed workspace, not
 * against the glass colour alone. This reads the scene palettes straight out
 * of islandDock.module.css, so a token edit that drops a pair under 4.5:1
 * fails here instead of in a screenshot review.
 */

const CSS = readFileSync(path.join(__dirname, 'islandDock.module.css'), 'utf8');

type Rgba = [number, number, number, number];

function sceneBlock(scene: 'morning' | 'evening'): string {
  const start = CSS.indexOf(`.layer[data-isl-scene='${scene}'] {`);
  expect(start).toBeGreaterThan(-1);
  return CSS.slice(start, CSS.indexOf('\n}', start));
}

function token(block: string, name: string): Rgba {
  const match = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`${name} missing`);
  return parseColor(match[1].trim());
}

function parseColor(value: string): Rgba {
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

// The workspace tier-0 ground each scene sits on, under the sheet's scrim
// (the --ml-color-scrim fallback in islandDock.module.css, rgba(10, 8, 4, 0.32)).
const SCRIM: Rgba = [10, 8, 4, 0.32];
const PAGE: Record<'morning' | 'evening', Rgba> = {
  morning: [242, 243, 245, 1],
  evening: [23, 23, 27, 1],
};

describe.each(['morning', 'evening'] as const)('Phil island %s palette', (scene) => {
  const block = sceneBlock(scene);
  const ground = over(token(block, '--isl-sheet-glass'), over(SCRIM, PAGE[scene]));
  const field = over(token(block, '--isl-control'), ground);
  const ink = token(block, '--isl-ink');
  const muted = token(block, '--isl-muted');

  it('keeps title and muted text at 4.5:1 on the composited glass', () => {
    expect(ratio(ink, ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(muted, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the composer placeholder at 4.5:1 on the field', () => {
    expect(ratio(muted, field)).toBeGreaterThanOrEqual(4.5);
  });

  // The user bubble left this palette on 2026-11-12: it paints itself in the
  // tone the person chose (DR-002/A5), and philBubbleTone.contrast.test.ts holds
  // every tone's pairs to 4.5:1 on both scenes.
  it('keeps the quick-reply chips at 4.5:1', () => {
    expect(block).not.toMatch(/--isl-bubble/);
    const chipValue = block.match(/--isl-chip:\s*([^;]+);/)?.[1].trim() ?? '';
    const chip = chipValue.startsWith('var(') ? token(block, '--isl-plate') : parseColor(chipValue);
    expect(ratio(ink, over(chip, ground))).toBeGreaterThanOrEqual(4.5);
  });

  /**
   * The pill bar (2026-10-27) sits on the page with no scrim under it, so its
   * text is measured against the bar's glass composited over the bare page.
   * The placeholder, the typed text, the status chip, the listening line and
   * the send control's glyph are the text on it.
   */
  describe('pill bar', () => {
    const bar = over(token(block, '--isl-bar-glass'), PAGE[scene]);

    it('keeps the typed text and the placeholder at 4.5:1 on the bar', () => {
      expect(ratio(ink, bar)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(muted, bar)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps the status chip, the stop control and the idle send at 4.5:1', () => {
      const chip = over(token(block, '--isl-status-fill'), bar);
      expect(ratio(token(block, '--isl-status-ink'), chip)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps the armed send glyph at 4.5:1 on the send control', () => {
      expect(
        ratio(token(block, '--isl-send-ink'), token(block, '--isl-send-fill')),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it('uses neutral gray or black glass without warm brown bias in evening mode', () => {
      if (scene === 'evening') {
        const barGlass = token(block, '--isl-bar-glass');
        const sheetGlass = token(block, '--isl-sheet-glass');
        expect(barGlass[2]).toBeGreaterThanOrEqual(barGlass[0]);
        expect(sheetGlass[2]).toBeGreaterThanOrEqual(sheetGlass[0]);
      }
    });

    it('paints the morning sheet solid white, so the warm page never tints it', () => {
      if (scene === 'morning') {
        const sheetGlass = token(block, '--isl-sheet-glass');
        expect(sheetGlass.slice(0, 3)).toEqual([255, 255, 255]);
        expect(sheetGlass[3] ?? 1).toBe(1);
      }
    });
  });
});
