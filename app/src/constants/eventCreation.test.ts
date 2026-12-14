import { describe, it, expect } from 'vitest';
import {
  EVENT_TEMPLATES,
  EVENT_THEMES,
  TYPOGRAPHY_STYLES,
  QUICK_ADD_FEATURES,
} from './eventCreation';

describe('Event Creation Constants', () => {
  describe('EVENT_TEMPLATES', () => {
    it('should have 5 templates', () => {
      expect(EVENT_TEMPLATES).toHaveLength(5);
    });

    it('each template should have required fields', () => {
      EVENT_TEMPLATES.forEach((t) => {
        expect(t).toHaveProperty('id');
        expect(t).toHaveProperty('label');
        expect(t).toHaveProperty('title');
        expect(t).toHaveProperty('image');
        expect(t).toHaveProperty('description');
        expect(t.image).toMatch(/^https:/);
      });
    });

    it('template IDs should be unique', () => {
      const ids = EVENT_TEMPLATES.map((t) => t.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });

  describe('EVENT_THEMES', () => {
    it('should have 7 themes', () => {
      expect(EVENT_THEMES).toHaveLength(7);
    });

    it('each theme should have gradient', () => {
      EVENT_THEMES.forEach((t) => {
        expect(t.gradient).toContain('linear-gradient');
      });
    });
  });

  describe('TYPOGRAPHY_STYLES', () => {
    it('should have 6 styles', () => {
      expect(TYPOGRAPHY_STYLES).toHaveLength(6);
    });

    it('each style should have font and weight', () => {
      TYPOGRAPHY_STYLES.forEach((s) => {
        expect(s.font).toBeTruthy();
        expect(s.weight).toBeTruthy();
      });
    });
  });

  describe('QUICK_ADD_FEATURES', () => {
    it('should have 10 features', () => {
      expect(QUICK_ADD_FEATURES).toHaveLength(10);
    });

    it('each feature should have icon (React component) and field name', () => {
      QUICK_ADD_FEATURES.forEach((f) => {
        expect(typeof f.icon).toBe('function');
        expect(f.field).toBeTruthy();
      });
    });

    it('feature IDs should be unique', () => {
      const ids = QUICK_ADD_FEATURES.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});
