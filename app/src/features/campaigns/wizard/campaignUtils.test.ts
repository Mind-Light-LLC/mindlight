import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  parseCurrency,
  CAMPAIGN_TYPES,
  PRE_LAUNCH_CHECKLIST,
} from './campaignUtils';

describe('campaignUtils', () => {
  describe('formatCurrency', () => {
    it('should format whole number', () => {
      expect(formatCurrency('5000')).toBe('5,000');
    });

    it('should format decimal', () => {
      expect(formatCurrency('1234.56')).toBe('1,234.56');
    });

    it('should strip non-numeric characters before formatting', () => {
      expect(formatCurrency('$5,000')).toBe('5,000');
    });

    it('should return empty string for falsy input', () => {
      expect(formatCurrency('')).toBe('');
      expect(formatCurrency(null)).toBe('');
      expect(formatCurrency(undefined)).toBe('');
    });

    it('should return empty for non-numeric strings', () => {
      expect(formatCurrency('abc')).toBe('');
    });
  });

  describe('parseCurrency', () => {
    it('should strip all non-numeric characters except dots', () => {
      expect(parseCurrency('$5,000.50')).toBe('5000.50');
    });

    it('should handle clean numbers', () => {
      expect(parseCurrency('100')).toBe('100');
    });
  });

  describe('CAMPAIGN_TYPES', () => {
    it('should have 10 campaign types', () => {
      expect(CAMPAIGN_TYPES).toHaveLength(10);
    });

    it('each type should have id, label, description, icon, and color', () => {
      CAMPAIGN_TYPES.forEach((ct) => {
        expect(ct.id).toBeTruthy();
        expect(ct.label).toBeTruthy();
        expect(ct.description).toBeTruthy();
        expect(ct.icon).toBeTruthy();
        expect(ct.color).toMatch(/^#/);
      });
    });

    it('IDs should be unique', () => {
      const ids = CAMPAIGN_TYPES.map((ct) => ct.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });

  describe('PRE_LAUNCH_CHECKLIST', () => {
    it('should have 8 checklist items', () => {
      expect(PRE_LAUNCH_CHECKLIST).toHaveLength(8);
    });

    it('each item should have id, title, description, and category', () => {
      PRE_LAUNCH_CHECKLIST.forEach((item) => {
        expect(item.id).toBeTruthy();
        expect(item.title).toBeTruthy();
        expect(item.description).toBeTruthy();
        expect(item.category).toBeTruthy();
      });
    });

    it('should have items across different categories', () => {
      const categories = new Set(PRE_LAUNCH_CHECKLIST.map((i) => i.category));
      expect(categories.size).toBeGreaterThanOrEqual(3);
    });
  });
});
