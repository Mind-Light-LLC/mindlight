import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const GRID_CSS = readFileSync(path.join(__dirname, 'cardGrid.module.css'), 'utf8');
const CHROME_CSS = readFileSync(path.join(__dirname, 'v8Chrome.module.css'), 'utf8');

function ruleBody(css: string, selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start));
}

describe('v8 workspace card glow and neutral chrome tokens', () => {
  it('binds each card border and ambient shadow to its workspace accent in oklab', () => {
    const cardInner = ruleBody(GRID_CSS, '.cardInner');
    expect(cardInner).toContain(
      '--card-glow-color: var(--wg-accent, var(--card-accent, #71717a));',
    );
    expect(cardInner).toContain('border: 1px solid');
    expect(cardInner).toContain('color-mix(in oklab, var(--card-glow-color)');
    expect(cardInner).toContain('box-shadow:');

    const eveningInner = ruleBody(GRID_CSS, ":global([data-ml-scene='evening']) .cardInner");
    expect(eveningInner).toContain('color-mix(');
    expect(eveningInner).toContain('var(--card-glow-color)');
  });

  it('replaces warm brown card chrome tokens with neutral zinc/gray surfaces while keeping workspace accents', () => {
    const eveningScope = ruleBody(CHROME_CSS, ":global([data-ml-scene='evening']) .scope");
    expect(eveningScope).toContain('--wg-card: rgba(34, 34, 41, 0.92);');
    expect(CHROME_CSS).not.toMatch(/rgba\(146,\s*112,\s*44/);

    expect(CHROME_CSS).toContain('--wg-accent: #4ade80;');
    expect(CHROME_CSS).toContain('--wg-accent: #c084fc;');
    expect(CHROME_CSS).toContain('--wg-accent: #f472b6;');
    expect(CHROME_CSS).toContain('--wg-accent: #2dd4bf;');
    expect(CHROME_CSS).toContain(".scope[data-page='events']");
    expect(CHROME_CSS).toContain('--wg-accent: #f4703a;');
    expect(CHROME_CSS).toContain(".scope[data-page='campaigns']");
    expect(CHROME_CSS).toContain('--wg-accent: #2563eb;');
    expect(CHROME_CSS).toContain(".scope[data-page='team']");
    expect(CHROME_CSS).toContain('--wg-accent: #6366f1;');
    expect(CHROME_CSS).toContain(".scope[data-page='team-chat']");
    expect(CHROME_CSS).toContain('--wg-accent: #0891b2;');
    expect(CHROME_CSS).toContain(".scope[data-page='verification']");
    expect(CHROME_CSS).toContain('--wg-accent: #0f766e;');
    expect(ruleBody(CHROME_CSS, '.v8Orb')).toContain('color-mix(in oklab, var(--wg-accent)');
  });
});
