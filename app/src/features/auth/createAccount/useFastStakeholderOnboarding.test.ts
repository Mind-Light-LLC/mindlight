import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ParticipationPreset } from './participationPreset';

let authUser: { user_metadata?: { full_name?: string } } | null = null;

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: authUser }),
}));
vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => ({ refreshMemberships: vi.fn() }),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@api', async () => ({
  ...(await vi.importActual<typeof import('@api')>('@api')),
  provisionRoleDoorPrincipal: vi.fn(),
}));

import { provisionRoleDoorPrincipal } from '@api';
import { useFastStakeholderOnboarding } from './useFastStakeholderOnboarding';

const submit = { preventDefault: vi.fn() } as unknown as React.FormEvent;

const renderDonor = (initialParticipation: ParticipationPreset | null = null) => {
  vi.mocked(provisionRoleDoorPrincipal).mockResolvedValue({
    data: { landingPath: '/dashboard' },
    error: null,
  } as Awaited<ReturnType<typeof provisionRoleDoorPrincipal>>);
  const hook = renderHook(() =>
    useFastStakeholderOnboarding({
      door: 'donor',
      userId: 'user-1',
      initialInviteToken: null,
      initialParticipation,
      onProvisioned: vi.fn(),
    }),
  );
  act(() => hook.result.current.setDisplayName('Avery Chen'));
  return hook;
};

describe('useFastStakeholderOnboarding', () => {
  beforeEach(() => {
    authUser = null;
    vi.mocked(provisionRoleDoorPrincipal).mockReset();
  });

  it('asks for a name before opening a workspace', async () => {
    const { result } = renderHook(() =>
      useFastStakeholderOnboarding({
        door: 'board',
        userId: 'user-1',
        initialInviteToken: null,
        initialParticipation: null,
        onProvisioned: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleProvision(submit);
    });

    expect(result.current.errorMessage).toContain('name');
    expect(provisionRoleDoorPrincipal).not.toHaveBeenCalled();
  });

  it('offers the Google name to a person instead of an empty box', () => {
    authUser = { user_metadata: { full_name: 'Avery Chen' } };
    const { result } = renderHook(() =>
      useFastStakeholderOnboarding({
        door: 'donor',
        userId: 'user-1',
        initialInviteToken: null,
        initialParticipation: null,
        onProvisioned: vi.fn(),
      }),
    );

    expect(result.current.displayName).toBe('Avery Chen');
  });

  describe('donor door participation', () => {
    it('lets one person give and volunteer, and saves both', async () => {
      const { result } = renderDonor();
      expect(result.current.participation).toEqual({ donor: true, volunteer: false });

      act(() => result.current.toggleParticipation('volunteer'));
      await act(async () => {
        await result.current.handleProvision(submit);
      });

      expect(provisionRoleDoorPrincipal).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'donor',
          userId: 'user-1',
          metadata: { participation: ['donor', 'volunteer'] },
        }),
      );
    });

    it('starts with only volunteer ticked when the person said "I volunteer"', async () => {
      const { result } = renderDonor('volunteer');
      expect(result.current.participation).toEqual({ donor: false, volunteer: true });

      await act(async () => {
        await result.current.handleProvision(submit);
      });

      expect(provisionRoleDoorPrincipal).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: { participation: ['volunteer'] } }),
      );
    });

    it('asks for at least one choice instead of provisioning an empty role', async () => {
      const { result } = renderDonor();

      act(() => result.current.toggleParticipation('donor'));
      await act(async () => {
        await result.current.handleProvision(submit);
      });

      expect(result.current.errorMessage).toContain('give, volunteer, or both');
      expect(provisionRoleDoorPrincipal).not.toHaveBeenCalled();
    });
  });
});
