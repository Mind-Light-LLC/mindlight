import { describe, it, expect } from 'vitest';

import { accentGlass, neutralGlass } from './accentGlass';
import { glass } from './tokens.glass';

describe('accentGlass', () => {
  it('falls back to neutral when the accent is missing or invalid', () => {
    expect(accentGlass('not-a-color', 'surface').border).toBe(glass.surface.border);
    expect(accentGlass(null, 'surface').border).toBe(glass.surface.border);
    expect(accentGlass(undefined).border).toBe(glass.surface.border);
  });

  it('applies an accent-tinted border and glow on surface', () => {
    const s = accentGlass('#9B59B6', 'surface');
    expect(String(s.border)).toContain('rgba(155, 89, 182');
    expect(String(s.boxShadow)).toContain('rgba(155, 89, 182');
  });

  it('keeps chrome neutral (accent comes from a spine, not the border)', () => {
    expect(accentGlass('#9B59B6', 'chrome').border).toBe(glass.chrome.border);
  });

  it('supports shorthand 3-digit hex', () => {
    expect(String(accentGlass('#abc', 'surface').border)).toContain('rgba(170, 187, 204');
  });

  it('neutralGlass matches the requested tier', () => {
    expect(neutralGlass('surface').border).toBe(glass.surface.border);
    expect(neutralGlass('overlay').border).toBe(glass.overlay.border);
  });
});
