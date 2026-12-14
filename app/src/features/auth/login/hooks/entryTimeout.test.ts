import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type React from 'react';

import { EntryTimeoutError, SIGN_IN_UNREACHABLE, withEntryTimeout } from './entryTimeout';
import { useLoginEntrySubmit } from './useLoginEntrySubmit';
import { useSsoEntry } from './useSsoEntry';

const never = <T>() => new Promise<T>(() => undefined);

describe('login entry timeouts', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('passes a prompt answer through untouched', async () => {
    await expect(withEntryTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
  });

  it('rejects a call that never answers once the ceiling passes', async () => {
    const pending = withEntryTimeout(never<string>(), 1000);
    const assertion = expect(pending).rejects.toBeInstanceOf(EntryTimeoutError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('treats a hung SSO probe as no SSO, so the email-code path still runs', async () => {
    const signInWithSso = vi.fn();
    const { result } = renderHook(() =>
      useSsoEntry({ lookupSsoDomain: () => never(), signInWithSso }),
    );
    const decision = result.current.resolveSsoEntry('someone@example.org');
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(decision).resolves.toEqual({ handled: false });
    expect(signInWithSso).not.toHaveBeenCalled();
  });

  it('stops "Continuing..." and says why when sending the code hangs', async () => {
    const setLoading = vi.fn();
    const setLocalError = vi.fn();
    const setLoginStage = vi.fn();
    const { result } = renderHook(() =>
      useLoginEntrySubmit({
        username: 'someone@example.org',
        password: '',
        devPasswordEnabled: false,
        intendedDestination: null,
        resolveSsoEntry: async () => ({ handled: false }),
        signInWithOtp: () => never(),
        clearAuthError: () => undefined,
        setUsername: () => undefined,
        setLocalError,
        setLoading,
        setLoginStage,
      }),
    );
    const event = { preventDefault: () => undefined } as unknown as React.FormEvent;
    await act(async () => {
      const submitted = result.current(event);
      await vi.advanceTimersByTimeAsync(20_000);
      await submitted;
    });
    expect(setLocalError).toHaveBeenLastCalledWith(SIGN_IN_UNREACHABLE);
    expect(setLoading).toHaveBeenLastCalledWith(false);
    expect(setLoginStage).not.toHaveBeenCalled();
  });
});
