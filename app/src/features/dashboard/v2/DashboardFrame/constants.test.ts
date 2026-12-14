import { describe, it, expect } from 'vitest';
import { FEATURED_SERVICES, NAV_ITEMS, WORKSPACE_NAV_ITEMS } from './constants';

describe('DashboardFrame Constants', () => {
  it('should export an array of nav items', () => {
    expect(Array.isArray(NAV_ITEMS)).toBe(true);
    expect(NAV_ITEMS.length).toBeGreaterThan(0);
  });

  it('each item should have id, label, and icon', () => {
    NAV_ITEMS.forEach((item) => {
      expect(item.id).toBeTruthy();
      expect(item.label).toBeTruthy();
      expect(item.icon).toBeTruthy();
    });
  });

  it('IDs should be unique', () => {
    const ids = NAV_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('should keep the featured services in the requested order', () => {
    expect(FEATURED_SERVICES.map((item) => item.id)).toEqual([
      'phil',
      'grants',
      'events',
      'client-portal',
    ]);
  });

  it('should keep workspace navigation separate from featured services', () => {
    const featuredIds = new Set(FEATURED_SERVICES.map((item) => item.id));
    WORKSPACE_NAV_ITEMS.forEach((item) => {
      expect(featuredIds.has(item.id)).toBe(false);
    });
  });

  it('should still expose financial management in the workspace section', () => {
    expect(WORKSPACE_NAV_ITEMS.find((item) => item.id === 'financials')).toBeDefined();
  });

  it('should include discovery-map in the workspace section', () => {
    expect(WORKSPACE_NAV_ITEMS.find((item) => item.id === 'discovery-map')).toBeDefined();
  });
});
