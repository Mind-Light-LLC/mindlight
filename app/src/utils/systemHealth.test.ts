import { describe, it, expect, vi } from 'vitest';
import { getMonitoringRecommendations } from './systemHealth';

// Mock api and monitoring dependencies
vi.mock('../api', () => ({
  api: {
    query: vi.fn(),
  },
}));
vi.mock('../lib/monitoring', () => ({
  trackEvent: vi.fn(),
}));

describe('systemHealth', () => {
  describe('getMonitoringRecommendations', () => {
    it('should return an array of monitoring service recommendations', () => {
      const recs = getMonitoringRecommendations();
      expect(Array.isArray(recs)).toBe(true);
      expect(recs.length).toBe(3);
    });

    it('each recommendation should have name, url, and purpose', () => {
      const recs = getMonitoringRecommendations();
      recs.forEach((rec) => {
        expect(rec).toHaveProperty('name');
        expect(rec).toHaveProperty('url');
        expect(rec).toHaveProperty('purpose');
        expect(rec.url).toMatch(/^https?:\/\//);
      });
    });

    it('should include UptimeRobot', () => {
      const recs = getMonitoringRecommendations();
      expect(recs.some((r) => r.name === 'UptimeRobot')).toBe(true);
    });
  });
});
