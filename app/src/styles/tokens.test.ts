import { describe, it, expect } from 'vitest';
import { COLORS, TYPOGRAPHY, EFFECTS, THEME_COLOR_OPTIONS } from './tokens';

describe('Design System Tokens', () => {
  describe('COLORS', () => {
    // Values are now spelled lowercase because they resolve through the
    // canonical palette, where a single spelling is what makes comparison
    // exact. Same colours, one case.
    it('should export primary brand colors', () => {
      expect(COLORS.WHITE).toBe('#ffffff');
      expect(COLORS.GOLD).toBe('#d4af37');
      expect(COLORS.DARK_BG).toBe('#0a0a0a');
      expect(COLORS.TEXT_OFF_WHITE).toBe('#f5efe0');
    });

    it('should export UI accent colors', () => {
      expect(COLORS.SUCCESS).toBe('#00ff88');
      expect(COLORS.ERROR).toBe('#ff4444');
      // INFO moved with the consolidation: the product had two blues meaning
      // the same thing (#3498db and #3b82f6) and now has one.
      expect(COLORS.INFO).toBe('#3b82f6');
      // WARN resolves to canonical semantic.warningDeep, distinct from
      // workspaceAccent.events.
      expect(COLORS.WARN).toBe('#d97706');
    });

    it('all color values should be strings', () => {
      Object.values(COLORS).forEach((color) => {
        expect(typeof color).toBe('string');
      });
    });
  });

  describe('TYPOGRAPHY', () => {
    it('should have font families', () => {
      expect(TYPOGRAPHY.FAMILIES.COURIER).toContain('JetBrains Mono');
      expect(TYPOGRAPHY.FAMILIES.INTER).toContain('Manrope');
      // familySerif changed to '"Newsreader", Georgia, serif' in Wave 0 grants token update
      expect(TYPOGRAPHY.FAMILIES.PLAYFAIR).toContain('Newsreader');
    });

    it('should have weight values', () => {
      expect(TYPOGRAPHY.WEIGHTS.LIGHT).toBe('300');
      expect(TYPOGRAPHY.WEIGHTS.BOLD).toBe('700');
    });

    it('should have letter spacing values', () => {
      expect(TYPOGRAPHY.LETTER_SPACING.TIGHT).toBe('0.5px');
      expect(TYPOGRAPHY.LETTER_SPACING.ULTRA).toBe('4px');
    });
  });

  describe('EFFECTS', () => {
    it('should export blur, shadow, and transition values', () => {
      expect(EFFECTS.GLASS_FILTER).toContain('blur');
      expect(EFFECTS.GLOW_SHADOW).toContain('30px');
      expect(EFFECTS.TRANSITION_SMOOTH).toContain('0.4s');
    });
  });

  describe('THEME_COLOR_OPTIONS', () => {
    it('should have 5 theme options', () => {
      expect(THEME_COLOR_OPTIONS).toHaveLength(5);
    });

    it('each option should have key, name, and color', () => {
      THEME_COLOR_OPTIONS.forEach((option) => {
        expect(option).toHaveProperty('key');
        expect(option).toHaveProperty('name');
        expect(option).toHaveProperty('color');
        expect(option.color).toMatch(/^#/);
      });
    });

    it('should include gold as the first option', () => {
      expect(THEME_COLOR_OPTIONS[0].key).toBe('gold');
      expect(THEME_COLOR_OPTIONS[0].color).toBe(COLORS.GOLD);
    });
  });
});
