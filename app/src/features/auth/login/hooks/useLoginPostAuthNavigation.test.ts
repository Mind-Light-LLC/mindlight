import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  loadActiveRun: vi.fn(),
  resolveTarget: vi.fn(),
}));

vi.mock('@api', () => ({
  onboardingRecoveryApi: { loadActiveRun: h.loadActiveRun },
}));

vi.mock('@lib/auth/postAuthLanding', () => ({
  resolvePublicLoginNavigationTarget: h.resolveTarget,
}));

vi.mock('@lib/nonprofitCache', () => ({ clearAllCachedNonprofitIds: vi.fn() }));
vi.mock('@lib/demoWorkspace', () => ({ clearDemoWorkspace: vi.fn() }));

import { useLoginPostAuthNavigation } from './useLoginPostAuthNavigation';

describe('useLoginPostAuthNavigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.resolveTarget.mockReturnValue('/map');
    h.loadActiveRun.mockResolvedValue({ data: null, error: null });
  });

  function renderNavigation(intendedDestination: string | null = null) {
    const navigateAfterAuth = vi.fn();
    renderHook(() =>
      useLoginPostAuthNavigation({
        mode: 'public',
        user: { id: 'user-1' },
        profileLoading: false,
        intendedDestination,
        fetchProfile: vi.fn().mockResolvedValue({ user_type: 'donor' }),
        getAalLevel: vi.fn().mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal1' }),
        navigateAfterAuth,
        setLoginStage: vi.fn(),
      }),
    );
    return navigateAfterAuth;
  }

  it('routes a workspace-less user to a server-persisted onboarding run', async () => {
    h.loadActiveRun.mockResolvedValue({
      data: { id: 'run-1', stage: 'provisioning' },
      error: null,
    });
    const navigateAfterAuth = renderNavigation();

    await waitFor(() => expect(navigateAfterAuth).toHaveBeenCalledWith('/onboarding'));
  });

  describe('?prompt=email with an already signed-in user', () => {
    const sameUser = { id: 'user-1' };

    function renderPromptForEmail(freshSignIn: boolean) {
      const navigateAfterAuth = vi.fn();
      const hook = renderHook(
        ({ fresh }: { fresh: boolean }) =>
          useLoginPostAuthNavigation({
            mode: 'public',
            user: sameUser,
            profileLoading: false,
            intendedDestination: null,
            fetchProfile: vi.fn().mockResolvedValue({ user_type: 'donor' }),
            getAalLevel: vi.fn().mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal1' }),
            navigateAfterAuth,
            setLoginStage: vi.fn(),
            freshSignIn: fresh,
          }),
        { initialProps: { fresh: freshSignIn } },
      );
      return { navigateAfterAuth, hook };
    }

    beforeEach(() => {
      window.history.replaceState({}, '', '/login?prompt=email');
    });

    afterEach(() => {
      window.history.replaceState({}, '', '/');
    });

    it('holds the email form instead of bouncing the mounted session', async () => {
      const { navigateAfterAuth } = renderPromptForEmail(false);
      await new Promise((r) => setTimeout(r, 20));
      expect(navigateAfterAuth).not.toHaveBeenCalled();
    });

    it('navigates after a re-login even though the user object is unchanged', async () => {
      const { navigateAfterAuth, hook } = renderPromptForEmail(false);
      await new Promise((r) => setTimeout(r, 20));
      expect(navigateAfterAuth).not.toHaveBeenCalled();

      hook.rerender({ fresh: true });

      await waitFor(() => expect(navigateAfterAuth).toHaveBeenCalledWith('/map'));
    });

    it('holds the email form on a cold load when the existing session hydrates after mount', async () => {
      const navigateAfterAuth = vi.fn();
      const hook = renderHook(
        ({ currentUser, fresh }: { currentUser: { id: string } | null; fresh: boolean }) =>
          useLoginPostAuthNavigation({
            mode: 'public',
            user: currentUser,
            profileLoading: false,
            intendedDestination: null,
            fetchProfile: vi.fn().mockResolvedValue({ user_type: 'donor' }),
            getAalLevel: vi.fn().mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal1' }),
            navigateAfterAuth,
            setLoginStage: vi.fn(),
            freshSignIn: fresh,
          }),
        { initialProps: { currentUser: null as { id: string } | null, fresh: false } },
      );

      // Simulate AuthContext getSessionAuth() resolving after mount on a hard reload
      hook.rerender({ currentUser: sameUser, fresh: false });
      await new Promise((r) => setTimeout(r, 20));
      expect(navigateAfterAuth).not.toHaveBeenCalled();

      // Once interactive sign-in completes, navigation proceeds
      hook.rerender({ currentUser: sameUser, fresh: true });
      await waitFor(() => expect(navigateAfterAuth).toHaveBeenCalledWith('/map'));
    });
  });

  it('does not override an explicit safe destination', async () => {
    h.resolveTarget.mockReturnValue('/pricing');
    const navigateAfterAuth = renderNavigation('/pricing');

    await waitFor(() => expect(navigateAfterAuth).toHaveBeenCalledWith('/pricing'));
    expect(h.loadActiveRun).not.toHaveBeenCalled();
  });
});
