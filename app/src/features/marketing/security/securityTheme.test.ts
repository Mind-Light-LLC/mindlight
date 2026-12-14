import { describe, expect, it } from 'vitest';

import { sec, secEase, secFont } from './securityTheme';

describe('securityTheme', () => {
  it('defines vellum palette tokens and cubic-bezier easing tuple', () => {
    expect(sec.bg).toBe('#F5F5F0');
    expect(sec.ink).toBe('#1A1A1A');
    expect(sec.gold).toBe('#B8860B');
    expect(secEase).toEqual([0.25, 0.46, 0.45, 0.94]);
  });

  it('preserves desktop font sizes and applies mobile legibility floors below 0.8rem', () => {
    expect(secFont(0.6, false)).toBe('0.6rem');
    expect(secFont(0.85, true)).toBe('0.85rem');
    expect(secFont(0.6, true)).toBe('0.75rem');
    expect(secFont(0.65, true)).toBe('0.8rem');
    expect(secFont(0.75, true)).toBe('0.86rem');
  });
});
