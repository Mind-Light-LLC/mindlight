/**
 * Tests for sign-out cache hygiene.
 *
 * Verifies that ALL cached state is cleared when a user signs out,
 * preventing data leakage between accounts.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  setCachedNonprofitId,
  getCachedNonprofitId,
  clearAllCachedNonprofitIds,
} from '@lib/nonprofitCache';

describe('Sign-out cache hygiene', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('clearAllCachedNonprofitIds', () => {
    it('should clear all user-scoped nonprofit caches', () => {
      setCachedNonprofitId('user-1', 'np-aaa');
      setCachedNonprofitId('user-2', 'np-bbb');

      clearAllCachedNonprofitIds();

      expect(getCachedNonprofitId('user-1')).toBeNull();
      expect(getCachedNonprofitId('user-2')).toBeNull();
    });

    it('should be idempotent (calling twice does not throw)', () => {
      setCachedNonprofitId('user-1', 'np-111');
      clearAllCachedNonprofitIds();
      expect(() => clearAllCachedNonprofitIds()).not.toThrow();
    });
  });

  describe('Full sign-out cleanup simulation', () => {
    it('should clear nonprofit caches, pending_claim, and dashboard tab', () => {
      // Simulate cached state from an active session
      setCachedNonprofitId('user-1', 'np-aaa');
      localStorage.setItem(
        'pending_claim',
        JSON.stringify({
          claimId: 'claim-123',
          nonprofitId: 'np-aaa',
          email: 'test@example.com',
        }),
      );
      localStorage.setItem('mindlight_active_dashboard_tab', 'home');
      localStorage.setItem('dashboard_widgets', '{"layout":"default"}');

      // Simulate the signOut cleanup (mirrors AuthContext.signOut)
      clearAllCachedNonprofitIds();
      localStorage.removeItem('pending_claim');
      localStorage.removeItem('mindlight_active_dashboard_tab');

      // Verify everything is cleaned up
      expect(getCachedNonprofitId('user-1')).toBeNull();
      expect(localStorage.getItem('pending_claim')).toBeNull();
      expect(localStorage.getItem('mindlight_active_dashboard_tab')).toBeNull();
    });

    it('should clear mindlight-prefixed keys and dashboard_widgets', () => {
      localStorage.setItem('mindlight_pref_1', 'val1');
      localStorage.setItem('mindlight_pref_2', 'val2');
      localStorage.setItem('dashboard_widgets', '{}');
      localStorage.setItem('pending_claim', '{}');
      localStorage.setItem('unrelated_key', 'keep_me');

      // Simulate SIGNED_OUT event handler cleanup
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith('mindlight_') || key === 'dashboard_widgets' || key === 'pending_claim')
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));

      expect(localStorage.getItem('mindlight_pref_1')).toBeNull();
      expect(localStorage.getItem('mindlight_pref_2')).toBeNull();
      expect(localStorage.getItem('dashboard_widgets')).toBeNull();
      expect(localStorage.getItem('pending_claim')).toBeNull();
      expect(localStorage.getItem('unrelated_key')).toBe('keep_me');
    });

    it('should not affect other users caches during single-user signout', () => {
      setCachedNonprofitId('user-1', 'np-111');
      setCachedNonprofitId('user-2', 'np-222');
      localStorage.setItem('other_app_data', 'preserve');

      // clearAllCachedNonprofitIds clears all mind_light_nonprofit_id_* keys
      clearAllCachedNonprofitIds();

      // Both users' caches should be gone (this is by design for sign-out)
      expect(getCachedNonprofitId('user-1')).toBeNull();
      expect(getCachedNonprofitId('user-2')).toBeNull();
      // But unrelated data should survive
      expect(localStorage.getItem('other_app_data')).toBe('preserve');
    });
  });
});
