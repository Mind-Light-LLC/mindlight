import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { isNoAccountOtpError, useLoginEntrySubmit } from './useLoginEntrySubmit';

describe('useLoginEntrySubmit', () => {
  it('identifies no-account OTP errors from code or message', () => {
    expect(isNoAccountOtpError({ code: 'otp_disabled' })).toBe(true);
    expect(isNoAccountOtpError({ message: 'Signups not allowed for otp' })).toBe(true);
    expect(isNoAccountOtpError({ message: 'Rate limit exceeded' })).toBe(false);
    expect(isNoAccountOtpError(null)).toBe(false);
  });

  it('routes to onNoAccountFound when signInWithOtp reports no account', async () => {
    const onNoAccountFound = vi.fn();
    const setLoginStage = vi.fn();
    const setLocalError = vi.fn();
    const signInWithOtp = vi.fn().mockResolvedValue({
      error: { message: 'Signups not allowed for otp', code: 'otp_disabled' },
    });

    const { result } = renderHook(() =>
      useLoginEntrySubmit({
        username: 'NewLeader@Nonprofit.org ',
        password: '',
        devPasswordEnabled: false,
        intendedDestination: null,
        resolveSsoEntry: vi.fn().mockResolvedValue({ handled: false }),
        signInWithOtp,
        clearAuthError: vi.fn(),
        setUsername: vi.fn(),
        setLocalError,
        setLoading: vi.fn(),
        setLoginStage,
        onNoAccountFound,
      }),
    );

    await act(async () => {
      await result.current({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    expect(onNoAccountFound).toHaveBeenCalledWith('newleader@nonprofit.org');
    expect(setLoginStage).not.toHaveBeenCalled();
    expect(setLocalError).toHaveBeenCalledWith('');
  });

  it('sends an OTP code and advances to email_verify when an account exists', async () => {
    const setLoginStage = vi.fn();
    const signInWithOtp = vi.fn().mockResolvedValue(null);

    const { result } = renderHook(() =>
      useLoginEntrySubmit({
        username: 'staff@mindlight.studio',
        password: '',
        devPasswordEnabled: false,
        intendedDestination: null,
        resolveSsoEntry: vi.fn().mockResolvedValue({ handled: false }),
        signInWithOtp,
        clearAuthError: vi.fn(),
        setUsername: vi.fn(),
        setLocalError: vi.fn(),
        setLoading: vi.fn(),
        setLoginStage,
      }),
    );

    await act(async () => {
      await result.current({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'staff@mindlight.studio',
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    expect(setLoginStage).toHaveBeenCalledWith('email_verify');
  });
});
