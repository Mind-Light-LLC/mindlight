/**
 * DR-011 and DR-002/A6. Home's chrome stays a briefing: brand gold, a painted
 * sky, and a confirmed zero that does not take the display figure. A zinc
 * accent on this page is the regression these rules exist to catch.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const chrome = readFileSync(
  resolve(process.cwd(), 'src/features/widgets/grid/v8Chrome.module.css'),
  'utf8',
);
const faces = readFileSync(
  resolve(process.cwd(), 'src/features/widgets/grid/v8Faces.module.css'),
  'utf8',
);

describe('DR-011 Home is a briefing', () => {
  it('paints Home chrome with brand gold in both scenes', () => {
    expect(chrome).not.toContain('--wg-accent: #52525b');
    expect(chrome).not.toContain('--wg-accent: #d4d4d8');
    const gold = chrome.match(/--wg-accent: var\(--ml-color-accent-gold\)/g) ?? [];
    expect(gold.length).toBeGreaterThanOrEqual(2);
    // UI-TOK-03: the 12px build link and the meter fills read --wg-gold, so that token stays ink.
    expect(chrome).not.toContain('--wg-gold: var(--ml-color-accent-gold)');
  });

  it('gives the live Home page a painted sky and an eyebrow title', () => {
    expect(chrome).toContain(".v8Page[data-page='home']");
    expect(chrome).toContain('radial-gradient');
    expect(chrome).toContain('text-transform: uppercase');
  });

  it('sets a confirmed zero quieter than a figure that needs a person', () => {
    expect(faces).toContain(".n[data-zero='true']");
    expect(faces).toContain(":global([data-page='home']) .n:not([data-zero='true'])");
  });
});
