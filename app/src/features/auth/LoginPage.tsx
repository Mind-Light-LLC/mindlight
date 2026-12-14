import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { AnimatePresence } from 'framer-motion';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { clearAuthHandoff, isDashboardRoute, writeAuthHandoff } from '@lib/auth/authHandoff';
import { getEmailOtpDigitLength } from '@/lib/auth/emailOtpLength';
import { isDevPasswordLoginEnabled, shouldSkipMfaForDev } from '@/lib/auth/devPasswordLogin';
import { enterpriseIdentityCta, enterpriseIdentityExpectation } from '@lib/auth/enterpriseIdentity';
import {
  useLoginPostAuthNavigation,
  usePendingClaimStorageCleanup,
} from './login/hooks/useLoginPostAuthNavigation';
import { extractTotpFactorId } from './login/totpFactorId';
import { useSsoEntry } from './login/hooks/useSsoEntry';
import { useLoginEntrySubmit } from './login/hooks/useLoginEntrySubmit';

import LoginLayout from './login/LoginLayout';
import type { LoginAuthContract } from './login/LoginAuthContract';
import EntranceSection from './login/EntranceSection';
import { TextPhilPhoneSection } from './login/TextPhilPhoneSection';
import RecoveryVerifySection from './login/RecoveryVerifySection';
import MfaVerificationSection from './login/MfaVerificationSection';
import AuthSystemDisconnectedScreen from './shared/AuthSystemDisconnectedScreen';
import './shared/authGlass.css';

const MFA_OTP_LEN = 6;

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const emailOtpDigitLen = getEmailOtpDigitLength();
  const intendedDestination =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? null;
  const {
    authProviderActive,
    user,
    signInWithOtp,
    verifyOtp,
    signIn,
    authError,
    getAalLevel,
    listMfaFactors,
    verifyMfa,
    signOut,
    clearAuthError,
    lookupSsoDomain,
    signInWithSso,
    signInWithGoogleOAuth,
  } = useAuth() as unknown as LoginAuthContract;

  const devPasswordEnabled = isDevPasswordLoginEnabled();
  const { resolveSsoEntry, probeSsoDomain, ssoHintFor } = useSsoEntry({
    lookupSsoDomain,
    signInWithSso,
  });

  const { profileLoading, fetchProfile } = useProfile() as {
    profileLoading: boolean;
    fetchProfile: (
      uid?: string | null,
      opts?: { silent?: boolean },
    ) => Promise<Record<string, unknown> | null | undefined>;
  };

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStage, setLoginStage] = useState('entrance');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');
  const otpRefs = useRef<HTMLInputElement[]>([]);
  const ssoHint = ssoHintFor(username);
  const resolvedProvider = ssoHint?.ssoAvailable ? ssoHint.providerKind : null;

  // Flips once an email code or password sign-in is accepted on this page, so
  // the post-auth hook navigates even when `?prompt=email` held an existing or
  // asynchronously hydrated session at mount.
  const [freshSignIn, setFreshSignIn] = useState(false);

  const openCreateAccount = () => {
    navigate('/create-account');
  };

  const handleGoogleSignIn = useCallback(async () => {
    if (!signInWithGoogleOAuth) return;
    clearAuthError?.();
    setLocalError('');
    setLoading(true);
    try {
      const result = await signInWithGoogleOAuth({
        redirectPath: intendedDestination || '/login',
      });
      if (result?.error) {
        setLocalError(
          result.friendlyError ||
            result.error.message ||
            'Could not start Google sign-in. Try again or use your work email.',
        );
        setLoading(false);
      }
    } catch (err) {
      setLocalError((err as Error).message || 'Could not start Google sign-in.');
      setLoading(false);
    }
  }, [signInWithGoogleOAuth, clearAuthError, intendedDestination]);

  const handleAuthenticatedEntry = useCallback(() => {
    setFreshSignIn(true);
  }, []);

  const handleInitialEntry = useLoginEntrySubmit({
    username,
    password,
    devPasswordEnabled,
    intendedDestination,
    resolveSsoEntry,
    signIn,
    signInWithOtp,
    clearAuthError,
    setUsername,
    setLocalError,
    setLoading,
    setLoginStage,
    onAuthenticatedEntry: handleAuthenticatedEntry,
  });

  const navigateAfterAuth = useCallback(
    (destination?: string | null) => {
      const finalDestination = destination || '/dashboard';

      if (isDashboardRoute(finalDestination)) {
        writeAuthHandoff(finalDestination);
      } else {
        clearAuthHandoff();
      }

      navigate(finalDestination, { replace: true });
    },
    [navigate],
  );

  const handleEmailOtpVerify = useCallback(
    async (code: string) => {
      const result = await verifyOtp(username.trim().toLowerCase(), code, 'email');
      if (result?.error) {
        throw new Error(
          result.friendlyError ||
            result.error.message ||
            'Invalid or expired code. Request a new email.',
        );
      }
      setFreshSignIn(true);
    },
    [username, verifyOtp],
  );

  const handleResendEmailCode = useCallback(async () => {
    const email = username.trim().toLowerCase();
    if (!email) {
      throw new Error('No email on file. Go back and request a code again.');
    }
    clearAuthError?.();
    const result = await signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (result?.error) {
      throw new Error(
        result.friendlyError || result.error.message || 'Could not send a sign-in code.',
      );
    }
  }, [username, signInWithOtp, clearAuthError]);

  // Shared post-auth navigation: profile refresh, MFA gate, pending-claim / intended destination.
  // Canonical hook; must not be duplicated inline here (see AUTH_WORKFLOW.md invariant #2).
  useLoginPostAuthNavigation({
    mode: 'public',
    user,
    profileLoading,
    intendedDestination,
    fetchProfile,
    getAalLevel,
    navigateAfterAuth,
    setLoginStage,
    // Dev-only: test-user emails skip the MFA verification stage so
    // signing in as the seeded Phil test admin (and similar) doesn't
    // require a TOTP. Always false in prod. See devPasswordLogin.ts.
    skipMfaGate: shouldSkipMfaForDev(user?.email ?? username),
    freshSignIn,
  });

  usePendingClaimStorageCleanup();

  useEffect(() => {
    if (loginStage === 'email_verify') {
      setOtpCode(Array.from({ length: emailOtpDigitLen }, () => ''));
    } else if (loginStage === 'mfa_verification') {
      setOtpCode(Array.from({ length: MFA_OTP_LEN }, () => ''));
    }
  }, [loginStage, emailOtpDigitLen]);

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const otpLen =
      loginStage === 'mfa_verification'
        ? MFA_OTP_LEN
        : loginStage === 'email_verify'
          ? emailOtpDigitLen
          : MFA_OTP_LEN;
    const newOtp = [...otpCode];
    while (newOtp.length < otpLen) newOtp.push('');
    while (newOtp.length > otpLen) newOtp.pop();
    newOtp[index] = value.slice(-1);
    setOtpCode(newOtp);
    if (value && index < otpLen - 1) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const displayError = localError || authError;
  const isTextPhilMode = new URLSearchParams(location.search).get('mode') === 'text-phil';

  if (authProviderActive === false) {
    return <AuthSystemDisconnectedScreen />;
  }

  return (
    <LoginLayout
      error={displayError}
      heading={isTextPhilMode ? 'Text Phil' : 'Sign in'}
      subheading={
        isTextPhilMode
          ? 'Enter your mobile number to verify and start texting Phil on iMessage.'
          : "Access your organization's workspace."
      }
      showcaseMode={isTextPhilMode ? 'phone' : 'workspace'}
    >
      <AnimatePresence mode="wait">
        {isTextPhilMode && (
          <TextPhilPhoneSection
            onSwitchToEmail={() => {
              navigate('/login', { replace: true });
            }}
          />
        )}
        {!isTextPhilMode && loginStage === 'entrance' && (
          <EntranceSection
            username={username}
            setUsername={setUsername}
            password={password}
            setPassword={setPassword}
            showPassword={showPassword}
            setShowPassword={setShowPassword}
            loading={loading}
            handleInitialEntry={handleInitialEntry}
            onStartTrial={openCreateAccount}
            passwordless={!devPasswordEnabled}
            onEmailBlur={probeSsoDomain}
            primaryCtaLabel={
              devPasswordEnabled
                ? 'Sign in'
                : resolvedProvider
                  ? enterpriseIdentityCta(resolvedProvider)
                  : ssoHint
                    ? 'Email me a sign-in code'
                    : 'Continue'
            }
            supportingText={
              resolvedProvider
                ? enterpriseIdentityExpectation(resolvedProvider, ssoHint.ssoRequired)
                : ssoHint
                  ? "We'll email you a one-time code to access your dashboard."
                  : "Enter your work email and we'll find the right sign-in method."
            }
            identityResolved={Boolean(ssoHint)}
            showForgotPassword={false}
            onGoogleSignIn={
              !resolvedProvider && signInWithGoogleOAuth ? handleGoogleSignIn : undefined
            }
          />
        )}
        {!isTextPhilMode && loginStage === 'mfa_verification' && (
          <MfaVerificationSection
            otpCode={otpCode}
            otpRefs={otpRefs}
            handleOtpChange={handleOtpChange}
            handleOtpKeyDown={handleOtpKeyDown}
            loading={loading}
            handleVerifyMfa={async () => {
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
                navigateAfterAuth(intendedDestination || '/dashboard');
              } catch (err) {
                setLocalError((err as Error).message || 'Invalid 2FA code.');
              } finally {
                setLoading(false);
              }
            }}
            handleCancel={async () => {
              await signOut();
              setLoginStage('entrance');
              setOtpCode(['', '', '', '', '', '']);
            }}
          />
        )}
        {!isTextPhilMode && loginStage === 'email_verify' && (
          <RecoveryVerifySection
            recoveryInput={username.trim().toLowerCase()}
            otpDigitLength={emailOtpDigitLen}
            otpCode={otpCode}
            setOtpCode={setOtpCode}
            otpRefs={otpRefs}
            handleOtpChange={handleOtpChange}
            handleOtpKeyDown={handleOtpKeyDown}
            handleVerifyRecovery={handleEmailOtpVerify}
            setLoginStage={() => {}}
            verificationTitle="Check your email"
            onResendCode={handleResendEmailCode}
            onUseDifferentEmail={() => {
              setLoginStage('entrance');
              setOtpCode(Array.from({ length: emailOtpDigitLen }, () => ''));
              clearAuthError?.();
            }}
          />
        )}
      </AnimatePresence>
    </LoginLayout>
  );
};

export default LoginPage;
