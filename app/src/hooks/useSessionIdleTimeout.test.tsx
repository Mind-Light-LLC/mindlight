import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSessionIdleTimeout } from './useSessionIdleTimeout';

const mockSignOut = vi.fn(() => Promise.resolve({ error: null }));
let mockUser: Record<string, any> | null = { id: 'user-1' };

vi.mock('@contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    user: mockUser,
    signOut: mockSignOut,
  })),
}));

vi.mock('@lib/monitoring', () => ({
  captureError: vi.fn(),
  trackEvent: vi.fn(),
}));

import { trackEvent } from '@lib/monitoring';

describe('useSessionIdleTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockUser = { id: 'user-1' };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('signs the user out after 10 minutes of inactivity', async () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useSessionIdleTimeout({
        enabled: true,
        onTimeout,
      }),
    );

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith(
      'session_idle_timeout',
      expect.objectContaining({
        timeoutMs: 10 * 60 * 1000,
        userId: 'user-1',
      }),
    );
    expect(mockSignOut).toHaveBeenCalledWith({ redirectTo: '/logged-out?reason=timeout' });
  });

  it('does not start an idle timer when the user is missing', async () => {
    mockUser = null;

    renderHook(() =>
      useSessionIdleTimeout({
        enabled: true,
      }),
    );

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('resets the timer on activity', async () => {
    renderHook(() =>
      useSessionIdleTimeout({
        enabled: true,
      }),
    );

    await vi.advanceTimersByTimeAsync(9 * 60 * 1000);
    document.dispatchEvent(new MouseEvent('mousemove'));
    await vi.advanceTimersByTimeAsync(9 * 60 * 1000);

    expect(mockSignOut).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
