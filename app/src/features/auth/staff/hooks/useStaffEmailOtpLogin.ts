import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { clearAuthHandoff, isDashboardRoute, writeAuthHandoff } from '@lib/auth/authHandoff';
import { getEmailOtpDigitLength } from '@/lib/auth/emailOtpLength';
import { extractTotpFactorId } from '../../login/totpFactorId';
import {
  useLoginPostAuthNavigation,
  usePendingClaimStorageCleanup,
} from '../../login/hooks/useLoginPostAuthNavigation';

const STAFF_DOMAIN = '@mindlight.studio';
const MFA_OTP_LEN = 6;

export type StaffEmailOtpStage = 'staff_email' | 'staff_otp' | 'mfa_verification';

/**
 * Passwordless staff login: email OTP, then optional TOTP MFA (same post-auth gate as password flow).
 */
export function useStaffEmailOtpLogin() {
  const defaultLanding = '/home';
  const navigate = useNavigate();
  const location = useLocation();
  const emailOtpDigitLen = getEmailOtpDigitLength();
  const intendedDestination = (location.state as { from?: { pathname?: string } } | null)?.from
    ?.pathname;

  const {
    user,
    signInWithOtp,
    verifyOtp,
    authError,
    getAalLevel,
    listMfaFactors,
    verifyMfa,
    signOut,
    clearAuthError,
  } = useAuth();

  const { profileLoading, fetchProfile } = useProfile();

  const [email, setEmail] = useState('');
  const [pendingOtpEmail, setPendingOtpEmail] = useState('');
  const [loginStage, setLoginStage] = useState<StaffEmailOtpStage>('staff_email');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');
  const otpRefs = useRef<HTMLInputElement[]>([]);

  const navigateAfterAuth = useCallback(
    (destination?: string | null) => {
      const finalDestination = destination || defaultLanding;
      if (isDashboardRoute(finalDestination)) {
        writeAuthHandoff(finalDestination);
      } else {
        clearAuthHandoff();
      }
      navigate(finalDestination, { replace: true });
    },
    [navigate],
  );

  useLoginPostAuthNavigation({
    mode: 'staff',
    user,
    profileLoading,
    intendedDestination,
    fetchProfile,
    getAalLevel,
    navigateAfterAuth,
    setLoginStage: setLoginStage as (s: string) => void,
  });
  usePendingClaimStorageCleanup();

  useEffect(() => {
    if (loginStage === 'staff_otp') {
      setOtpCode(Array.from({ length: emailOtpDigitLen }, () => ''));
    } else if (loginStage === 'mfa_verification') {
      setOtpCode(Array.from({ length: MFA_OTP_LEN }, () => ''));
    }
  }, [loginStage, emailOtpDigitLen]);

  const handleSendCode = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return;
    if (!trimmed.endsWith(STAFF_DOMAIN)) {
      setLocalError(`Staff sign-in requires a ${STAFF_DOMAIN} email address.`);
      return;
    }
    setLoading(true);
    clearAuthError();
    try {
      const result = await signInWithOtp({
        email: trimmed,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (result?.error) {
        throw new Error(
          result.friendlyError || result.error.message || 'Could not send a sign-in code.',
        );
      }
      setPendingOtpEmail(trimmed);
      setLoginStage('staff_otp');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not send a sign-in code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailOtp = useCallback(
    async (code: string) => {
      const result = await verifyOtp(pendingOtpEmail, code, 'email');
      if (result?.error) {
        throw new Error(
          result.friendlyError ||
            result.error.message ||
            'That code is not valid or has expired. Try again.',
        );
      }
    },
    [pendingOtpEmail, verifyOtp],
  );

  const handleUseDifferentEmail = useCallback(() => {
    setLoginStage('staff_email');
    setPendingOtpEmail('');
    setOtpCode(Array.from({ length: emailOtpDigitLen }, () => ''));
    clearAuthError();
  }, [emailOtpDigitLen, clearAuthError]);

  const handleResendEmailCode = useCallback(async () => {
    const target = pendingOtpEmail.trim().toLowerCase();
    if (!target) {
      throw new Error('No email on file. Request a new code from the previous step.');
    }
    if (!target.endsWith(STAFF_DOMAIN)) {
      throw new Error(`Staff sign-in requires a ${STAFF_DOMAIN} email address.`);
    }
    clearAuthError();
    const result = await signInWithOtp({
      email: target,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    if (result?.error) {
      throw new Error(
        result.friendlyError || result.error.message || 'Could not send a sign-in code.',
      );
    }
  }, [pendingOtpEmail, signInWithOtp, clearAuthError]);

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const otpLen =
      loginStage === 'mfa_verification'
        ? MFA_OTP_LEN
        : loginStage === 'staff_otp'
          ? emailOtpDigitLen
          : MFA_OTP_LEN;
    const newOtp = [...otpCode];
    while (newOtp.length < otpLen) newOtp.push('');
    while (newOtp.length > otpLen) newOtp.pop();
    newOtp[index] = value.slice(-1);
    setOtpCode(newOtp);
    if (value && index < otpLen - 1) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyMfaSubmit = async () => {
    const code = otpCode.join('');
    if (code.length < MFA_OTP_LEN) return;
    setLocalError('');
    setLoading(true);
    try {
      const totpFactor = extractTotpFactorId(await listMfaFactors());
      if (!totpFactor) {
        throw new Error('No enrolled 2FA method found.');
      }
      await verifyMfa(totpFactor, code);
      navigateAfterAuth(intendedDestination || defaultLanding);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid 2FA code.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaCancel = async () => {
    await signOut();
    setLoginStage('staff_email');
    setPendingOtpEmail('');
    setEmail('');
    setOtpCode(Array.from({ length: MFA_OTP_LEN }, () => ''));
    setLocalError('');
  };

  return {
    loginStage,
    email,
    setEmail,
    pendingOtpEmail,
    loading,
    localError,
    setLocalError,
    otpCode,
    setOtpCode,
    otpRefs,
    emailOtpDigitLen,
    displayError: localError || authError,
    handleSendCode,
    handleVerifyEmailOtp,
    handleUseDifferentEmail,
    handleResendEmailCode,
    handleOtpChange,
    handleOtpKeyDown,
    handleVerifyMfaSubmit,
    handleMfaCancel,
    clearAuthError,
  };
}
