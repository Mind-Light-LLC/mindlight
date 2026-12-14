import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useFreshWorkspaceReset } from './useFreshWorkspaceReset';

describe('useFreshWorkspaceReset', () => {
  it('returns false and does nothing when disabled', () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const onResetComplete = vi.fn();

    const { result } = renderHook(() =>
      useFreshWorkspaceReset({
        enabled: false,
        authSessionLoading: false,
        userId: 'user-1',
        signOut,
        onResetComplete,
      }),
    );

    expect(result.current).toBe(false);
    expect(signOut).not.toHaveBeenCalled();
    expect(onResetComplete).not.toHaveBeenCalled();
  });

  it('waits while authSessionLoading is true', () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const onResetComplete = vi.fn();

    const { result } = renderHook(() =>
      useFreshWorkspaceReset({
        enabled: true,
        authSessionLoading: true,
        userId: 'user-1',
        signOut,
        onResetComplete,
      }),
    );

    expect(result.current).toBe(true);
    expect(signOut).not.toHaveBeenCalled();
    expect(onResetComplete).not.toHaveBeenCalled();
  });

  it('completes reset immediately without signing out when no user is signed in', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const onResetComplete = vi.fn();

    renderHook(() =>
      useFreshWorkspaceReset({
        enabled: true,
        authSessionLoading: false,
        userId: undefined,
        signOut,
        onResetComplete,
      }),
    );

    await waitFor(() => {
      expect(onResetComplete).toHaveBeenCalledTimes(1);
    });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('signs out without redirecting and calls onResetComplete when a user is signed in', async () => {
    const signOut = vi.fn().mockResolvedValue({});
    const onResetComplete = vi.fn();

    renderHook(() =>
      useFreshWorkspaceReset({
        enabled: true,
        authSessionLoading: false,
        userId: 'user-existing',
        signOut,
        onResetComplete,
      }),
    );

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledWith({ redirectTo: null });
      expect(onResetComplete).toHaveBeenCalledTimes(1);
    });
  });
});
