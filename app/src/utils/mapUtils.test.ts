import { describe, it, expect } from 'vitest';
import {
  CATEGORY_ICONS,
  CATEGORY_COLORS,
  getCategoryIcon,
  isPartner,
  getMarkerColor,
} from './mapUtils';

describe('mapUtils', () => {
  describe('CATEGORY_ICONS', () => {
    it('should have icons for all 11 categories', () => {
      expect(Object.keys(CATEGORY_ICONS)).toHaveLength(11);
    });
    it('each icon should be a function (React component)', () => {
      Object.values(CATEGORY_ICONS).forEach((icon) => {
        expect(typeof icon).toBe('function');
      });
    });
  });

  describe('CATEGORY_COLORS', () => {
    it('should have colors for all categories including aliases', () => {
      expect(Object.keys(CATEGORY_COLORS).length).toBeGreaterThanOrEqual(11);
    });
    it('each color should be a valid hex code', () => {
      Object.values(CATEGORY_COLORS).forEach((color) => {
        expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      });
    });
  });

  describe('getCategoryIcon', () => {
    it('should return the correct icon for a known category', () => {
      expect(getCategoryIcon('Education')).toBe(CATEGORY_ICONS['Education']);
    });
    it('should handle comma-separated categories (use first)', () => {
      expect(getCategoryIcon('Education, Health & Wellness')).toBe(CATEGORY_ICONS['Education']);
    });
    it('should fall back to FaHandsHelping for unknown', () => {
      const fallback = getCategoryIcon('Unknown Category');
      expect(fallback).toBe(CATEGORY_ICONS['Community Services']);
    });
    it('should handle null/empty input', () => {
      expect(getCategoryIcon(null)).toBe(CATEGORY_ICONS['Community Services']);
      expect(getCategoryIcon('')).toBe(CATEGORY_ICONS['Community Services']);
    });
  });

  describe('isPartner', () => {
    it('should return true for founding_partner', () => {
      expect(isPartner({ quality_tier: 'founding_partner' })).toBe(true);
    });
    it('should return true for verified partners', () => {
      expect(isPartner({ quality_tier: 'verified' })).toBe(true);
      expect(isPartner({ quality_tier: 'premium' })).toBe(true);
    });
    it('should return true for video_partner', () => {
      expect(isPartner({ quality_tier: 'video_partner' })).toBe(true);
    });
    it('should return true for legacy verified_partner plan', () => {
      expect(isPartner({ plan_type: 'verified_partner' })).toBe(true);
    });
    it('should return false for regular nonprofits', () => {
      expect(isPartner({ quality_tier: 'basic' })).toBe(false);
      expect(isPartner({})).toBe(false);
    });
    it('should return false for null', () => {
      expect(isPartner(null)).toBe(false);
    });
  });

  describe('getMarkerColor', () => {
    it('should return gold for verified nonprofits', () => {
      expect(getMarkerColor('Education', false, true)).toBe('#D4AF37');
    });
    it('should return gold for Mind Light Film category', () => {
      expect(getMarkerColor('Mind Light Film')).toBe('#D4AF37');
    });
    it('should return category color for known categories', () => {
      expect(getMarkerColor('Education')).toBe('#82B1FF');
      expect(getMarkerColor('Environment')).toBe('#69F0AE');
    });
    it('should handle comma-separated categories', () => {
      expect(getMarkerColor('Education, Environment')).toBe('#82B1FF');
    });
    it('should return fallback color for unknown categories', () => {
      expect(getMarkerColor('Unknown')).toBe('#7EB5A6');
    });
    it('should handle null/empty input', () => {
      expect(getMarkerColor(null)).toBe('#7EB5A6');
      expect(getMarkerColor('')).toBe('#7EB5A6');
    });
  });
});
