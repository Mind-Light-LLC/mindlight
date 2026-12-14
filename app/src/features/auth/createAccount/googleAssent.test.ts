import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { recordSignupAssent } = vi.hoisted(() => ({
  recordSignupAssent: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@api', async () => ({
  ...(await vi.importActual<typeof import('@api')>('@api')),
  legalAssentApi: { recordSignupAssent },
}));

import { GOOGLE_ASSENT_KEY, useRecordGoogleSignupAssent } from './googleAssent';

describe('useRecordGoogleSignupAssent', () => {
  beforeEach(() => {
    recordSignupAssent.mockClear();
    recordSignupAssent.mockResolvedValue({ error: null });
    window.sessionStorage.removeItem(GOOGLE_ASSENT_KEY);
  });

  it('records the assent carried across the Google redirect, once we know who signed in', () => {
    window.sessionStorage.setItem(GOOGLE_ASSENT_KEY, '1');

    renderHook(() => useRecordGoogleSignupAssent('user-42'));

    expect(recordSignupAssent).toHaveBeenCalledTimes(1);
    expect(recordSignupAssent).toHaveBeenCalledWith('user-42', 'stakeholder-role-door-google');
    expect(window.sessionStorage.getItem(GOOGLE_ASSENT_KEY)).toBeNull();
  });

  it('records nothing for a person who never ticked the box on the way to Google', () => {
    renderHook(() => useRecordGoogleSignupAssent('user-42'));

    expect(recordSignupAssent).not.toHaveBeenCalled();
  });

  it('waits while nobody is signed in, and keeps the flag for when they are', () => {
    window.sessionStorage.setItem(GOOGLE_ASSENT_KEY, '1');

    const { rerender } = renderHook(
      ({ userId }: { userId: string | null }) => useRecordGoogleSignupAssent(userId),
      { initialProps: { userId: null } as { userId: string | null } },
    );
    expect(recordSignupAssent).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(GOOGLE_ASSENT_KEY)).toBe('1');

    rerender({ userId: 'user-42' });
    expect(recordSignupAssent).toHaveBeenCalledTimes(1);
  });

  it('records one assent only, even when the page renders again', () => {
    window.sessionStorage.setItem(GOOGLE_ASSENT_KEY, '1');

    const { rerender } = renderHook(() => useRecordGoogleSignupAssent('user-42'));
    rerender();

    expect(recordSignupAssent).toHaveBeenCalledTimes(1);
  });

  it('does not strand the signup when the record cannot be written', () => {
    recordSignupAssent.mockRejectedValueOnce(new Error('offline'));
    window.sessionStorage.setItem(GOOGLE_ASSENT_KEY, '1');

    expect(() => renderHook(() => useRecordGoogleSignupAssent('user-42'))).not.toThrow();
  });
});
