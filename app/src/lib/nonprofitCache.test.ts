import { describe, it, expect, beforeEach } from 'vitest';
import {
  getCachedNonprofitId,
  setCachedNonprofitId,
  clearCachedNonprofitId,
  clearAllCachedNonprofitIds,
} from './nonprofitCache';

describe('nonprofitCache (user-scoped)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('getCachedNonprofitId', () => {
    it('should return null when nothing is cached', () => {
      expect(getCachedNonprofitId('user-1')).toBeNull();
    });

    it('should return cached ID for the correct user', () => {
      setCachedNonprofitId('user-1', 'np-123');
      expect(getCachedNonprofitId('user-1')).toBe('np-123');
    });

    it("should NOT return another user's cached ID", () => {
      setCachedNonprofitId('user-1', 'np-123');
      expect(getCachedNonprofitId('user-2')).toBeNull();
    });
  });

  describe('setCachedNonprofitId', () => {
    it('should store ID scoped to userId', () => {
      setCachedNonprofitId('user-1', 'np-456');
      expect(localStorage.getItem('mind_light_nonprofit_id_user-1')).toBe('np-456');
    });

    it('should not store null/falsy values', () => {
      setCachedNonprofitId('user-1', null);
      expect(localStorage.getItem('mind_light_nonprofit_id_user-1')).toBeNull();
    });

    it('should allow different users to cache different IDs', () => {
      setCachedNonprofitId('user-1', 'np-aaa');
      setCachedNonprofitId('user-2', 'np-bbb');
      expect(getCachedNonprofitId('user-1')).toBe('np-aaa');
      expect(getCachedNonprofitId('user-2')).toBe('np-bbb');
    });
  });

  describe('clearCachedNonprofitId', () => {
    it("should remove only the specified user's cached ID", () => {
      setCachedNonprofitId('user-1', 'np-789');
      setCachedNonprofitId('user-2', 'np-abc');
      clearCachedNonprofitId('user-1');
      expect(getCachedNonprofitId('user-1')).toBeNull();
      expect(getCachedNonprofitId('user-2')).toBe('np-abc');
    });

    it('should not throw if nothing is cached', () => {
      expect(() => clearCachedNonprofitId('user-1')).not.toThrow();
    });
  });

  describe('clearAllCachedNonprofitIds', () => {
    it('should remove ALL user-scoped caches', () => {
      setCachedNonprofitId('user-1', 'np-111');
      setCachedNonprofitId('user-2', 'np-222');
      setCachedNonprofitId('user-3', 'np-333');
      clearAllCachedNonprofitIds();
      expect(getCachedNonprofitId('user-1')).toBeNull();
      expect(getCachedNonprofitId('user-2')).toBeNull();
      expect(getCachedNonprofitId('user-3')).toBeNull();
    });

    it('should not remove unrelated localStorage keys', () => {
      localStorage.setItem('other_key', 'keep_me');
      setCachedNonprofitId('user-1', 'np-111');
      clearAllCachedNonprofitIds();
      expect(localStorage.getItem('other_key')).toBe('keep_me');
    });
  });
});
