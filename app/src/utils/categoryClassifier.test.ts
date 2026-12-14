import { describe, it, expect } from 'vitest';
import { detectCategory, getCategories, isValidCategory } from './categoryClassifier';

describe('categoryClassifier', () => {
  describe('detectCategory', () => {
    it('should detect Education from name keywords', () => {
      expect(detectCategory('City Academy of Learning')).toBe('Education');
    });

    it('should detect Health & Wellness from description', () => {
      expect(
        detectCategory(
          'Generic Org',
          'We provide healthcare and mental health counseling services',
        ),
      ).toBe('Health & Wellness');
    });

    it('should detect Environment from mission statement', () => {
      expect(
        detectCategory(
          'Green Initiative',
          '',
          'Our mission is climate conservation and sustainability',
        ),
      ).toBe('Environment');
    });

    it('should detect Animal Welfare', () => {
      expect(detectCategory('City Animal Rescue', 'We rescue dogs, cats, and shelter pets')).toBe(
        'Animal Welfare',
      );
    });

    it('should detect Youth Mentorship', () => {
      expect(detectCategory('Boys and Girls Club', 'Youth mentorship and support for teens')).toBe(
        'Youth Mentorship',
      );
    });

    it('should detect Senior Services', () => {
      expect(
        detectCategory('Sunset Elder Care', 'Services for senior citizens and aging adults'),
      ).toBe('Senior Services');
    });

    it('should detect Arts & Culture', () => {
      expect(
        detectCategory('City Arts Museum', 'Showcasing cultural performance and dance arts'),
      ).toBe('Arts & Culture');
    });

    it('should detect International', () => {
      expect(
        detectCategory('Global Refugee Alliance', 'International humanitarian aid for refugees'),
      ).toBe('International');
    });

    it('should give bonus points for keywords appearing in the name', () => {
      // "education" in name gives +2 bonus on top of keyword match
      const withNameMatch = detectCategory('Education Academy', 'We provide tutoring');
      const withoutNameMatch = detectCategory('Local Group', 'We provide education tutoring');
      expect(withNameMatch).toBe('Education');
      expect(withoutNameMatch).toBe('Education');
    });

    it('should default to Community Services for unclassified orgs', () => {
      expect(detectCategory('XYZ Corp', 'We do things')).toBe('Community Services');
    });

    it('should handle empty strings', () => {
      expect(detectCategory()).toBe('Community Services');
      expect(detectCategory('', '', '')).toBe('Community Services');
    });

    it('should detect Community Services for relevant keywords', () => {
      expect(detectCategory('Helping Hands', 'A food bank fighting hunger and poverty')).toBe(
        'Community Services',
      );
    });

    it('should detect Community Engagement', () => {
      expect(
        detectCategory(
          'Neighborhood Civic Alliance',
          'Grassroots community volunteer engagement and empowerment',
        ),
      ).toBe('Community Engagement');
    });
  });

  describe('getCategories', () => {
    it('should return an array of all category names', () => {
      const categories = getCategories();
      expect(Array.isArray(categories)).toBe(true);
      expect(categories.length).toBe(10);
      expect(categories).toContain('Education');
      expect(categories).toContain('Health & Wellness');
      expect(categories).toContain('Environment');
    });
  });

  describe('isValidCategory', () => {
    it('should return true for valid categories', () => {
      expect(isValidCategory('Education')).toBe(true);
      expect(isValidCategory('Health & Wellness')).toBe(true);
      expect(isValidCategory('Animal Welfare')).toBe(true);
    });

    it('should return false for invalid categories', () => {
      expect(isValidCategory('Fake Category')).toBe(false);
      expect(isValidCategory('')).toBe(false);
      expect(isValidCategory('education')).toBe(false); // case-sensitive
    });
  });
});
