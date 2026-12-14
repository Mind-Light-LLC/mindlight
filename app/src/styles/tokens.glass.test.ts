import { describe, expect, it } from 'vitest';
import { glass, motion } from './tokens.glass';

describe('glass tier tokens', () => {
  it('exposes exactly the chrome, surface, and overlay tiers', () => {
    expect(Object.keys(glass).sort()).toEqual(['chrome', 'overlay', 'surface']);
  });

  it.each(['chrome', 'surface', 'overlay'] as const)(
    '%s tier exposes bg, bgSolid, blur, border, innerHighlight, shadow',
    (tier) => {
      const tokens = glass[tier];
      expect(tokens.bg).toContain(`var(--ml-glass-${tier}-bg`);
      expect(tokens.bgSolid).toContain(`var(--ml-glass-${tier}-bg-solid`);
      expect(tokens.blur).toContain('blur(');
      expect(tokens.blur).toContain('saturate(');
      expect(tokens.border).toContain('1px solid');
      expect(tokens.innerHighlight).toContain('inset 0 1px 0');
      expect(tokens.shadow).toContain(`var(--ml-glass-${tier}-shadow`);
    },
  );

  it('only the overlay tier carries a scrim color', () => {
    expect(glass.overlay.scrim).toContain('var(--ml-glass-overlay-scrim');
    expect(glass.chrome.scrim).toBeUndefined();
    expect(glass.surface.scrim).toBeUndefined();
  });
});

describe('glass motion tokens', () => {
  it('durations parse to the 150-200ms band with ease-out', () => {
    const fast = Number.parseInt(motion.fast, 10);
    const base = Number.parseInt(motion.base, 10);
    expect(fast).toBeGreaterThanOrEqual(150);
    expect(base).toBeLessThanOrEqual(200);
    expect(fast).toBeLessThanOrEqual(base);
    expect(motion.easing).toBe('ease-out');
  });
});
