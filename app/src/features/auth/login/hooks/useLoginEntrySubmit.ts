import React, { useCallback, useContext } from 'react';
import { UNSAFE_NavigationContext } from 'react-router';

import { EMAIL_CODE_TIMEOUT_MS, withEntryTimeout } from './entryTimeout';
import type { SsoEntryDecision } from './useSsoEntry';

/**
 * The login form's submit handler, which is really a routing decision between three
 * ways into the product: an organisation's identity provider, a dev-only password, and
 * an emailed code.
 *
 * Lifted out of LoginPage on 2026-08-25, when adding the SSO branch pushed that file
 * over the modularity cap. The seam is honest rather than convenient: this is the only
 * place that decides which door a given address goes through, and that decision is worth
 * reading without 300 lines of panel styling around it.
 */

export interface LoginEntrySubmitDeps {
  username: string;
  password: string;
  devPasswordEnabled: boolean;
  intendedDestination: string | null;
  resolveSsoEntry: (
    email: string,
    options?: { redirectPath?: string },
  ) => Promise<SsoEntryDecision>;
  signIn?: (
    email: string,
    password: string,
  ) => Promise<{ error?: { message?: string } | null; friendlyError?: string } | null>;
  signInWithOtp: (args: {
    email: string;
    options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
  }) => Promise<{
    error?: { message?: string; code?: string } | null;
    friendlyError?: string;
  } | null>;
  clearAuthError: () => void;
  setUsername: (v: string) => void;
  setLocalError: (v: string) => void;
  setLoading: (v: boolean) => void;
  setLoginStage: (v: string) => void;
  onNoAccountFound?: (email: string) => void;
  onAuthenticatedEntry?: () => void;
}

export function isNoAccountOtpError(
  error: { message?: string; code?: string } | null | undefined,
  friendlyError?: string,
): boolean {
  if (!error && !friendlyError) return false;
  if (error?.code === 'otp_disabled' || error?.code === 'user_not_found') return true;
  const combined = `${error?.message ?? ''} ${friendlyError ?? ''}`;
  return /signups not allowed|user not found|no account|not registered|account does not exist/i.test(
    combined,
  );
}

export function useLoginEntrySubmit({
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
  onNoAccountFound,
  onAuthenticatedEntry,
}: LoginEntrySubmitDeps) {
  const navCtx = useContext(UNSAFE_NavigationContext);
  const submitEntry = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const email = username.trim().toLowerCase();
      if (!email) return;
      setLocalError('');
      setLoading(true);
      try {
        clearAuthError?.();

        // Ahead of every other path on purpose. An organisation that requires SSO must
        // not be enterable by a route this form chose first; putting the probe after
        // the password or code branch would make the ordering itself the bypass. In
        // production the dev-password branch below is compiled out, so today this only
        // reorders two live paths, but the ordering is the part that has to survive.
        const sso = await resolveSsoEntry(email, {
          redirectPath: intendedDestination || '/dashboard',
        });
        if (sso.handled) {
          // The browser is on its way to the IdP unless something went wrong; the
          // decision carries an error only when it is staying here.
          if (sso.error) setLocalError(sso.error);
          return;
        }

        // Dev-only password path: when the flag is on AND the user supplied
        // a password, sign in directly. Production builds compile the flag
        // to false so this branch is unreachable in prod. See
        // src/lib/auth/devPasswordLogin.ts for the full posture.
        if (devPasswordEnabled && password && signIn) {
          const result = await signIn(email, password);
          if (result?.error) {
            setLocalError(
              result.friendlyError || result.error.message || 'Invalid email or password.',
            );
            return;
          }
          setUsername(email);
          onAuthenticatedEntry?.();
          // useLoginPostAuthNavigation picks up the new `user` and routes
          // (with MFA skipped for test users via `skipMfaGate` below).
          return;
        }

        // Bounded so a hung auth or database call ends in the catch below with a
        // readable message, instead of leaving the button on "Continuing..." forever.
        const result = await withEntryTimeout(
          signInWithOtp({
            email,
            options: {
              shouldCreateUser: false,
              emailRedirectTo: `${window.location.origin}/login`,
            },
          }),
          EMAIL_CODE_TIMEOUT_MS,
        );
        if (result?.error) {
          if (isNoAccountOtpError(result.error, result.friendlyError)) {
            clearAuthError?.();
            setUsername(email);
            if (onNoAccountFound) {
              onNoAccountFound(email);
              return;
            }
            if (navCtx?.navigator) {
              navCtx.navigator.push(`/onboarding?email=${encodeURIComponent(email)}`, {
                prefillEmail: email,
              });
              return;
            }
          }
          setLocalError(
            result.friendlyError || result.error.message || 'Could not send a sign-in code.',
          );
          return;
        }
        setUsername(email);
        setLoginStage('email_verify');
      } catch (err) {
        setLocalError((err as Error).message || 'Could not send a sign-in code.');
      } finally {
        setLoading(false);
      }
    },
    [
      clearAuthError,
      devPasswordEnabled,
      intendedDestination,
      navCtx,
      onAuthenticatedEntry,
      onNoAccountFound,
      password,
      resolveSsoEntry,
      setLocalError,
      setLoading,
      setLoginStage,
      setUsername,
      signIn,
      signInWithOtp,
      username,
    ],
  );

  return submitEntry;
}
