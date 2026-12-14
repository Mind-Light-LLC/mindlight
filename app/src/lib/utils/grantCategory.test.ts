import { describe, it, expect } from 'vitest';
import { inferCategory, CATEGORY_CONFIG } from './grantCategory';

// ═══════════════════════════════════════════════════════════════════════════
// GRANT CATEGORY INFERENCE — UNIT TESTS
// ═══════════════════════════════════════════════════════════════════════════

describe('grantCategory', () => {
  // ── inferCategory ────────────────────────────────────────────────────────

  describe('inferCategory', () => {
    it('preserves a category that is already set and not "other"', () => {
      expect(inferCategory({ category: 'health' })).toBe('health');
      expect(inferCategory({ category: 'education' })).toBe('education');
      expect(inferCategory({ category: 'arts' })).toBe('arts');
    });

    it('re-classifies when the category is "other"', () => {
      const grant = {
        category: 'other',
        title: 'Health and Wellness Initiative',
      };
      expect(inferCategory(grant)).toBe('health');
    });

    it('re-classifies when category is null/undefined', () => {
      expect(inferCategory({ title: 'Community Garden Project' })).toBe('community');
      expect(inferCategory({ title: 'STEM Research Grant' })).toBe('stem');
    });

    // ── Health category patterns ──
    it('detects health keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Mental Health Initiative' })).toBe(
        'health',
      );
      expect(
        inferCategory({ category: 'other', description: 'NIH funded biomedical research' }),
      ).toBe('health');
      expect(inferCategory({ category: 'other', title: 'Cancer Treatment Research' })).toBe(
        'health',
      );
      expect(
        inferCategory({ category: 'other', title: 'Public Health Emergency Preparedness' }),
      ).toBe('health');
      expect(inferCategory({ category: 'other', title: 'Vaccine Distribution Program' })).toBe(
        'health',
      );
      expect(
        inferCategory({ category: 'other', funder_name: 'National Institutes of Health' }),
      ).toBe('health');
    });

    // ── Energy category ──
    it('detects energy keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Solar Energy Initiative' })).toBe('energy');
      expect(inferCategory({ category: 'other', title: 'Nuclear Power Research Grant' })).toBe(
        'energy',
      );
      expect(
        inferCategory({ category: 'other', description: 'Department of Energy program' }),
      ).toBe('energy');
      expect(inferCategory({ category: 'other', title: 'Renewable Grid Modernization' })).toBe(
        'energy',
      );
    });

    // ── Education category ──
    it('detects education keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Student Literacy Program' })).toBe(
        'education',
      );
      expect(inferCategory({ category: 'other', title: 'Teacher Training Initiative' })).toBe(
        'education',
      );
      expect(
        inferCategory({ category: 'other', description: 'Curriculum development for schools' }),
      ).toBe('education');
    });

    // ── Environment category ──
    it('detects environment keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Climate Change Adaptation' })).toBe(
        'environment',
      );
      expect(inferCategory({ category: 'other', title: 'Water Conservation Project' })).toBe(
        'environment',
      );
      expect(
        inferCategory({ category: 'other', description: 'Sustainability and ecology grant' }),
      ).toBe('environment');
    });

    // ── Arts category ──
    it('detects arts keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Museum Expansion Grant' })).toBe('arts');
      expect(inferCategory({ category: 'other', title: 'Community Theater Program' })).toBe('arts');
      expect(
        inferCategory({ category: 'other', description: 'Humanities and creative arts funding' }),
      ).toBe('arts');
    });

    // ── Community category ──
    it('detects community keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Neighborhood Revitalization' })).toBe(
        'community',
      );
      expect(inferCategory({ category: 'other', title: 'Economic Development Zone Grant' })).toBe(
        'community',
      );
      expect(
        inferCategory({ category: 'other', description: 'Civic engagement and housing' }),
      ).toBe('community');
    });

    // ── Youth category ──
    it('detects youth keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Youth Mentorship Program' })).toBe('youth');
      expect(
        inferCategory({ category: 'other', description: 'Services for children and teens' }),
      ).toBe('youth');
    });

    // ── Social Services category ──
    it('detects social services keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Workforce Development Grant' })).toBe(
        'social_services',
      );
      expect(inferCategory({ category: 'other', description: 'Food bank and hunger relief' })).toBe(
        'social_services',
      );
      expect(inferCategory({ category: 'other', title: 'Homelessness Prevention Program' })).toBe(
        'social_services',
      );
      expect(inferCategory({ category: 'other', title: 'Disability Services Initiative' })).toBe(
        'social_services',
      );
    });

    // ── STEM category ──
    it('detects STEM keywords', () => {
      expect(inferCategory({ category: 'other', title: 'Science Research Grant' })).toBe('stem');
      expect(inferCategory({ category: 'other', description: 'Technology innovation fund' })).toBe(
        'stem',
      );
      expect(inferCategory({ category: 'other', title: 'Engineering Research Program' })).toBe(
        'stem',
      );
    });

    // ── Focus areas ──
    it('matches against focus_areas array', () => {
      const grant = {
        category: 'other',
        title: 'General Grant',
        focus_areas: ['health and wellness', 'disease prevention'],
      };
      expect(inferCategory(grant)).toBe('health');
    });

    // ── Funder name ──
    it('matches against funder_name', () => {
      const grant = {
        category: 'other',
        title: 'Annual Operating Grant',
        funder_name: 'Department of Energy',
      };
      expect(inferCategory(grant)).toBe('energy');
    });

    // ── Falls back to "other" ──
    it('returns "other" when no patterns match', () => {
      expect(
        inferCategory({
          category: 'other',
          title: 'Annual Operating Fund',
          description: 'General organizational support',
        }),
      ).toBe('other');
    });

    // ── Edge cases ──
    it('handles empty/missing fields gracefully', () => {
      expect(inferCategory({})).toBe('other');
      expect(inferCategory({ category: null })).toBe('other');
      expect(inferCategory({ title: null, description: null })).toBe('other');
    });

    it('handles grant with empty focus_areas array', () => {
      expect(
        inferCategory({
          category: 'other',
          title: 'Generic Grant',
          focus_areas: [],
        }),
      ).toBe('other');
    });

    // ── Priority order ──
    it('returns the FIRST matching category (health before energy, etc.)', () => {
      // Health comes first in the rules array, so it should win when both match
      const grant = {
        category: 'other',
        title: 'Health and Energy Program',
      };
      expect(inferCategory(grant)).toBe('health');
    });
  });

  // ── CATEGORY_CONFIG ──────────────────────────────────────────────────────

  describe('CATEGORY_CONFIG', () => {
    it('has a config entry for every known category', () => {
      const expected = [
        'health',
        'education',
        'environment',
        'energy',
        'stem',
        'technology',
        'community',
        'social_services',
        'housing',
        'arts',
        'youth',
        'other',
      ];
      expected.forEach((key) => {
        expect(CATEGORY_CONFIG).toHaveProperty(key);
        expect(CATEGORY_CONFIG[key]).toHaveProperty('label');
        expect(CATEGORY_CONFIG[key]).toHaveProperty('emoji');
        expect(CATEGORY_CONFIG[key]).toHaveProperty('color');
      });
    });

    it('has unique labels for each category', () => {
      const labels = Object.values(CATEGORY_CONFIG).map((c) => c.label);
      expect(new Set(labels).size).toBe(labels.length);
    });

    it('has valid hex colors', () => {
      Object.values(CATEGORY_CONFIG).forEach((config) => {
        expect(config.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      });
    });
  });
});
