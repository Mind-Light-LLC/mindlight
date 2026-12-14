import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const signInWithOtp = vi.fn().mockResolvedValue({ data: {}, error: null });
const signInWithGoogleOAuth = vi.fn().mockResolvedValue({ data: {}, error: null });
const verifyOtp = vi.fn().mockResolvedValue({ data: { user: { id: 'user-9' } }, error: null });

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, signInWithOtp, verifyOtp, signInWithGoogleOAuth }),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile: vi.fn() }),
}));
const { linkSessionPhone, toastInfo } = vi.hoisted(() => ({
  linkSessionPhone: vi.fn(),
  toastInfo: vi.fn(),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ info: toastInfo, error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@api', async () => ({
  ...(await vi.importActual<typeof import('@api')>('@api')),
  legalAssentApi: { recordSignupAssent: vi.fn().mockResolvedValue({ error: null }) },
  verificationSelfApi: { linkSessionPhone },
}));

import { PHIL_LINE_NOT_LINKED, useStakeholderSignIn } from './useStakeholderSignIn';

const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;

describe('useStakeholderSignIn', () => {
  it('validates email and legal assent before sending the code', async () => {
    const { result } = renderHook(() =>
      useStakeholderSignIn({
        door: 'board',
        initialInviteToken: 'tok-99',
        participation: null,
        onSignedIn: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleSendOtp(event);
    });
    expect(result.current.errorMessage).toContain('valid email');

    act(() => {
      result.current.setEmail('seat@mindlight.studio');
      result.current.setAssentChecked(true);
    });
    await act(async () => {
      await result.current.handleSendOtp(event);
    });
    expect(signInWithOtp).toHaveBeenCalledTimes(1);
    expect(result.current.otpSent).toBe(true);
  });

  it('reports the signed-in person after the code is verified', async () => {
    const onSignedIn = vi.fn();
    const { result } = renderHook(() =>
      useStakeholderSignIn({
        door: null,
        initialInviteToken: null,
        participation: null,
        onSignedIn,
      }),
    );

    act(() => {
      result.current.setEmail('avery@example.org');
      result.current.setOtpCode('123456');
    });
    await act(async () => {
      await result.current.handleVerifyOtp(event);
    });

    expect(verifyOtp).toHaveBeenCalledWith('avery@example.org', '123456', 'email');
    expect(onSignedIn).toHaveBeenCalledWith('user-9');
    expect(linkSessionPhone).not.toHaveBeenCalled();
  });

  describe('Phone', () => {
    const renderPhoneHook = (onSignedIn = vi.fn()) => {
      const hook = renderHook(() =>
        useStakeholderSignIn({
          door: null,
          initialInviteToken: null,
          participation: null,
          onSignedIn,
        }),
      );
      act(() => hook.result.current.switchMethod('phone'));
      return hook;
    };

    it('refuses a number it cannot text, before any code is sent', async () => {
      signInWithOtp.mockClear();
      const { result } = renderPhoneHook();

      act(() => {
        result.current.setPhone('555-0134');
        result.current.setAssentChecked(true);
      });
      await act(async () => {
        await result.current.handleSendOtp(event);
      });

      expect(result.current.errorMessage).toContain('valid mobile number');
      expect(signInWithOtp).not.toHaveBeenCalled();
    });

    it('still requires legal assent before texting a code', async () => {
      signInWithOtp.mockClear();
      const { result } = renderPhoneHook();

      act(() => result.current.setPhone('5105550134'));
      await act(async () => {
        await result.current.handleSendOtp(event);
      });

      expect(result.current.errorMessage).toContain('Terms of Service');
      expect(signInWithOtp).not.toHaveBeenCalled();
    });

    it('texts the code to the number in the shape the sign-in service expects', async () => {
      signInWithOtp.mockClear();
      const { result } = renderPhoneHook();

      act(() => {
        result.current.setPhone('5105550134');
        result.current.setAssentChecked(true);
      });
      expect(result.current.phone).toBe('(510) 555-0134');
      await act(async () => {
        await result.current.handleSendOtp(event);
      });

      expect(signInWithOtp).toHaveBeenCalledWith({ phone: '+15105550134' });
      expect(result.current.otpSent).toBe(true);
      expect(result.current.destination).toBe('(510) 555-0134');
    });

    const verifyByPhone = async (onSignedIn = vi.fn()) => {
      toastInfo.mockClear();
      const { result } = renderPhoneHook(onSignedIn);
      act(() => {
        result.current.setPhone('+1 510 555 0134');
        result.current.setOtpCode('654321');
      });
      await act(async () => {
        await result.current.handleVerifyOtp(event);
      });
      return { result, onSignedIn };
    };

    it("puts the number on Phil's line after the code verifies, naming no number", async () => {
      linkSessionPhone.mockReset().mockResolvedValue({ data: { verified: true }, error: null });
      const { onSignedIn } = await verifyByPhone();

      expect(linkSessionPhone).toHaveBeenCalledTimes(1);
      expect(linkSessionPhone).toHaveBeenCalledWith();
      expect(onSignedIn).toHaveBeenCalledWith('user-9');
      expect(toastInfo).not.toHaveBeenCalled();
    });

    it.each([
      ['the service refuses the number', () => Promise.resolve({ data: null, error: 'claimed' })],
      ['the call itself fails', () => Promise.reject(new Error('network'))],
    ])('signs the person in and says so when %s', async (_label, answer) => {
      linkSessionPhone.mockReset().mockImplementation(answer);
      const { result, onSignedIn } = await verifyByPhone();

      expect(onSignedIn).toHaveBeenCalledWith('user-9');
      expect(result.current.errorMessage).toBeNull();
      expect(toastInfo).toHaveBeenCalledTimes(1);
      expect(toastInfo).toHaveBeenCalledWith(PHIL_LINE_NOT_LINKED);
    });

    it('does not wait on the line link before finishing the sign-in', async () => {
      linkSessionPhone.mockReset().mockReturnValue(new Promise(() => undefined));
      const { onSignedIn } = await verifyByPhone();

      expect(onSignedIn).toHaveBeenCalledWith('user-9');
    });

    it('does not link when the code is refused', async () => {
      linkSessionPhone.mockReset().mockResolvedValue({ data: null, error: null });
      verifyOtp.mockResolvedValueOnce({ data: null, error: { message: 'Token has expired' } });
      const { onSignedIn } = await verifyByPhone();

      expect(linkSessionPhone).not.toHaveBeenCalled();
      expect(onSignedIn).not.toHaveBeenCalled();
    });

    it('checks the code as a text code and reports the signed-in person', async () => {
      linkSessionPhone.mockReset().mockResolvedValue({ data: null, error: null });
      verifyOtp.mockClear();
      const onSignedIn = vi.fn();
      const { result } = renderPhoneHook(onSignedIn);

      act(() => {
        result.current.setPhone('+1 510 555 0134');
        result.current.setOtpCode('654321');
      });
      await act(async () => {
        await result.current.handleVerifyOtp(event);
      });

      expect(verifyOtp).toHaveBeenCalledWith('+15105550134', '654321', 'sms');
      expect(onSignedIn).toHaveBeenCalledWith('user-9');
    });

    it('goes back to the first step when the person switches to email', async () => {
      const { result } = renderPhoneHook();

      act(() => {
        result.current.setPhone('5105550134');
        result.current.setAssentChecked(true);
      });
      await act(async () => {
        await result.current.handleSendOtp(event);
      });
      expect(result.current.otpSent).toBe(true);

      act(() => result.current.switchMethod('email'));
      expect(result.current.method).toBe('email');
      expect(result.current.otpSent).toBe(false);
    });
  });

  describe('Google', () => {
    it('requires legal assent before leaving for Google, then returns to the chosen door', async () => {
      signInWithGoogleOAuth.mockClear();
      const { result } = renderHook(() =>
        useStakeholderSignIn({
          door: 'donor',
          initialInviteToken: null,
          participation: 'volunteer',
          onSignedIn: vi.fn(),
        }),
      );

      await act(async () => {
        await result.current.handleGoogle();
      });
      expect(result.current.errorMessage).toContain('Terms of Service');
      expect(signInWithGoogleOAuth).not.toHaveBeenCalled();

      act(() => result.current.setAssentChecked(true));
      await act(async () => {
        await result.current.handleGoogle();
      });
      expect(signInWithGoogleOAuth).toHaveBeenCalledTimes(1);
      const [options] = signInWithGoogleOAuth.mock.calls[0] as [{ redirectPath: string }];
      expect(options.redirectPath.startsWith('/create-account')).toBe(true);
      expect(options.redirectPath).toContain('type=donor');
      expect(options.redirectPath).toContain('as=volunteer');
      expect(window.sessionStorage.getItem('ml.stakeholderGoogleAssent')).toBe('1');
      window.sessionStorage.removeItem('ml.stakeholderGoogleAssent');
    });

    it('returns to the bare page when the person has not chosen a door yet', async () => {
      signInWithGoogleOAuth.mockClear();
      const { result } = renderHook(() =>
        useStakeholderSignIn({
          door: null,
          initialInviteToken: null,
          participation: null,
          onSignedIn: vi.fn(),
        }),
      );

      act(() => result.current.setAssentChecked(true));
      await act(async () => {
        await result.current.handleGoogle();
      });

      const [options] = signInWithGoogleOAuth.mock.calls[0] as [{ redirectPath: string }];
      expect(options.redirectPath).toBe('/create-account');
      window.sessionStorage.removeItem('ml.stakeholderGoogleAssent');
    });
  });
});
