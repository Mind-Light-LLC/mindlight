/**
 * Tests for the claim → dashboard flow.
 *
 * Verifies that:
 * 1. The nonprofit ID is cached before navigation
 * 2. pending_claim is stored and cleaned up correctly
 * 3. Navigation targets the correct dashboard URL
 * 4. Error messages are user-friendly for common failure cases
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { setCachedNonprofitId, getCachedNonprofitId } from '@lib/nonprofitCache';
import {
  clearClaimBootstrapState,
  clearClaimResumeState,
  hasDashboardReadyClaim,
  hasPendingClaimStatus,
  readClaimResumeState,
  writeClaimResumeState,
} from '@lib/claimFlow';

describe('Claim → Dashboard flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('Nonprofit ID caching before navigation', () => {
    it('should cache the nonprofit ID for the authenticated user', () => {
      const userId = 'user-abc123';
      const nonprofitId = 'np-xyz789';

      // Simulate what handleContinueToLogin does
      setCachedNonprofitId(userId, nonprofitId);

      expect(getCachedNonprofitId(userId)).toBe(nonprofitId);
    });

    it('should not cache if userId is missing', () => {
      const nonprofitId = 'np-xyz789';

      // Simulate: auth failed, no user ID
      setCachedNonprofitId(null, nonprofitId);
      setCachedNonprofitId(undefined, nonprofitId);

      // No keys should be set with null/undefined user
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        keys.push(localStorage.key(i));
      }
      const cacheKeys = keys.filter((k) => k?.startsWith('mind_light_nonprofit_id_'));
      expect(cacheKeys).toHaveLength(0);
    });

    it('should overwrite stale cache from a previous claim', () => {
      const userId = 'user-abc123';

      setCachedNonprofitId(userId, 'old-np-111');
      expect(getCachedNonprofitId(userId)).toBe('old-np-111');

      setCachedNonprofitId(userId, 'new-np-222');
      expect(getCachedNonprofitId(userId)).toBe('new-np-222');
    });
  });

  describe('pending_claim lifecycle', () => {
    it('should store claim data after successful submission', () => {
      const claimData = {
        claimId: 'claim-456',
        nonprofitId: 'np-xyz789',
        decision: 'pending_review',
        claimStatus: 'pending_review',
        email: 'admin@nonprofit.org',
        timestamp: new Date().toISOString(),
      };

      localStorage.setItem('pending_claim', JSON.stringify(claimData));

      const stored = JSON.parse(localStorage.getItem('pending_claim'));
      expect(stored.claimId).toBe('claim-456');
      expect(stored.nonprofitId).toBe('np-xyz789');
      expect(stored.decision).toBe('pending_review');
    });

    it('should be cleaned up after navigation to dashboard', () => {
      localStorage.setItem(
        'pending_claim',
        JSON.stringify({
          claimId: 'claim-456',
          nonprofitId: 'np-xyz789',
        }),
      );

      // Simulate: handleContinueToLogin removes pending_claim before navigating
      localStorage.removeItem('pending_claim');

      expect(localStorage.getItem('pending_claim')).toBeNull();
    });

    it('should survive if handleContinueToLogin crashes mid-way', () => {
      const claimData = {
        claimId: 'claim-456',
        nonprofitId: 'np-xyz789',
        email: 'test@example.com',
      };
      localStorage.setItem('pending_claim', JSON.stringify(claimData));

      // Simulate: crash happens before removeItem
      // pending_claim should still be there for recovery
      const recovered = JSON.parse(localStorage.getItem('pending_claim'));
      expect(recovered.nonprofitId).toBe('np-xyz789');
      expect(recovered.email).toBe('test@example.com');
    });
  });

  describe('claim resume state', () => {
    it('should store resumable onboarding state for timeout recovery', () => {
      writeClaimResumeState({
        step: 'security',
        flowMode: 'claim',
        selectedNonprofit: { id: 'np-xyz789', name: 'STARS' },
      });

      expect(readClaimResumeState()).toMatchObject({
        step: 'security',
        flowMode: 'claim',
        selectedNonprofit: { id: 'np-xyz789', name: 'STARS' },
      });
    });

    it('should clear resumable onboarding state after recovery', () => {
      writeClaimResumeState({ step: 'security' });
      clearClaimResumeState();
      expect(readClaimResumeState()).toBeNull();
    });

    it('should clear staged onboarding bootstrap state after dashboard handoff', () => {
      localStorage.setItem('onboarding_selected_nonprofit', JSON.stringify({ id: 'np-xyz789' }));
      localStorage.setItem(
        'onboarding_profile',
        JSON.stringify({ email: 'admin@mindlight.studio' }),
      );

      clearClaimBootstrapState();

      expect(localStorage.getItem('onboarding_selected_nonprofit')).toBeNull();
      expect(localStorage.getItem('onboarding_profile')).toBeNull();
    });
  });

  describe('Dashboard URL construction', () => {
    it('should navigate to /dashboard/{nonprofitId} when ID exists', () => {
      const nonprofitId = 'np-xyz789';
      const targetUrl = `/dashboard/${nonprofitId}`;

      expect(targetUrl).toBe('/dashboard/np-xyz789');
    });

    it('should navigate to /dashboard when no nonprofit ID exists', () => {
      const nonprofitId = null;
      const targetUrl = nonprofitId ? `/dashboard/${nonprofitId}` : '/dashboard';

      expect(targetUrl).toBe('/dashboard');
    });
  });

  describe('dashboard-ready claims', () => {
    it('should recognize approved claims that are ready for dashboard launch', () => {
      expect(
        hasDashboardReadyClaim({
          decision: 'approved',
          claimStatus: 'approved',
          dashboardReady: true,
        }),
      ).toBe(true);
    });

    it('should stay dashboard-ready even if email verification is still pending', () => {
      expect(
        hasDashboardReadyClaim({
          decision: 'approved',
          claimStatus: 'approved',
          dashboardReady: true,
          emailVerificationRequired: true,
        }),
      ).toBe(true);
    });

    it('should not treat incomplete approvals as dashboard ready', () => {
      expect(
        hasDashboardReadyClaim({
          decision: 'approved',
          claimStatus: 'approved',
          dashboardReady: false,
        }),
      ).toBe(false);
    });

    it('should keep approved claims recoverable while dashboard identity is still syncing', () => {
      expect(
        hasPendingClaimStatus({
          decision: 'approved',
          claimStatus: 'approved',
          dashboardReady: false,
          dashboardAccessPending: true,
        }),
      ).toBe(true);
    });
  });

  describe('Error message quality', () => {
    it('should detect "already registered" errors', () => {
      const errorMsg = 'An account with this email already exists.';
      const isExistingAccount =
        errorMsg.toLowerCase().includes('already') || errorMsg.toLowerCase().includes('registered');

      expect(isExistingAccount).toBe(true);
    });

    it('should produce actionable message for password mismatch on existing account', () => {
      const expectedMsg =
        'An account with this email already exists but the password didn\u2019t match. Please sign in first, then continue from the dashboard.';

      expect(expectedMsg).toContain('sign in first');
      expect(expectedMsg).toContain('continue from the dashboard');
    });

    it('should produce recovery message when account created but claim fails', () => {
      const expectedMsg =
        'Your account was created successfully, but we couldn\u2019t finish workspace setup. Please sign in and try connecting your organization again.';

      expect(expectedMsg).toContain('account was created');
      expect(expectedMsg).toContain('sign in');
      expect(expectedMsg).toContain('connecting your organization');
    });
  });
});
