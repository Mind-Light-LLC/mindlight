import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phil's panel is neutral in both scenes (2026-11-16): the morning arm had been
 * warm paper and bronze. These read the module straight off disk, so a token
 * edit that brings tan back fails here instead of in a screenshot review.
 */
const css = readFileSync(path.join(__dirname, 'philNeutralSurface.module.css'), 'utf8');

function arm(scene: 'morning' | 'evening'): string {
  const match = css.match(
    new RegExp(
      `\\[data-ml-scene='${scene}'\\] \\.surface\\.surface\\[data-scene-native='true'\\] \\{([^}]*)\\}`,
    ),
  );
  return match?.[1] ?? '';
}

/** The warm hues the theme contract's morning arm and the brand gold use. */
const WARM = [
  /146,\s*112,\s*44/,
  /212,\s*175,\s*55/,
  /#896722/i,
  /#d4af37/i,
  /#faf6ea/i,
  /#f4efe1/i,
  /#fffdf7/i,
];

describe('philNeutralSurface', () => {
  it.each(['morning', 'evening'] as const)(
    'republishes the %s surface, ink and accent set',
    (scene) => {
      const block = arm(scene);
      for (const token of [
        '--ml-color-surface-card',
        '--ml-color-border-subtle',
        '--ml-color-text-primary',
        '--ml-color-text-muted',
        '--ml-color-accent-gold',
        '--ml-glass-button-gold-bg',
      ]) {
        expect(block, `${scene} ${token}`).toContain(`${token}:`);
      }
    },
  );

  it('carries no tan or bronze in either scene', () => {
    for (const warm of WARM) expect(css).not.toMatch(warm);
  });

  it('leaves the app ground to the island sheet, which publishes it clear', () => {
    expect(css).not.toMatch(/--ml-color-bg-app\s*:/);
  });
});
