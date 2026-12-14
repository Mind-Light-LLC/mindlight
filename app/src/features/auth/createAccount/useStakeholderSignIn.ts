import type React from 'react';
import { useState } from 'react';
import { legalAssentApi, verificationSelfApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { buildCreateAccountSearchString, type RoleDoorKind } from './accountTypeDoor';
import { GOOGLE_ASSENT_KEY } from './googleAssent';
import type { ParticipationPreset } from './participationPreset';
import { formatSignInPhoneInput, toSignInPhone } from './signInPhone';

/** Where the one-time code goes: an inbox, or a text to a mobile number. */
export type SignInMethod = 'email' | 'phone';

interface OtpResponse {
  data?: { user?: { id?: string } | null } | null;
  error?: { message?: string } | null;
  friendlyError?: string;
}

interface GoogleOAuthResponse {
  error?: { message?: string } | null;
  friendlyError?: string;
}

type OtpSendArgs =
  | { email: string; options?: { shouldCreateUser?: boolean; emailRedirectTo?: string } }
  | { phone: string };

interface AuthHookShape {
  user: { email?: string } | null;
  signInWithGoogleOAuth?: (options?: {
    redirectPath?: string;
  }) => Promise<GoogleOAuthResponse | null>;
  signInWithOtp?: (args: OtpSendArgs) => Promise<OtpResponse | null>;
  verifyOtp?: (
    identifier: string,
    code: string,
    type: 'email' | 'sms',
  ) => Promise<OtpResponse | null>;
}

export interface StakeholderSignInParams {
  /** Null when the person has not said who they are yet; the question comes after sign-in. */
  door: RoleDoorKind | null;
  initialInviteToken: string | null;
  participation: ParticipationPreset | null;
  onSignedIn: (userId: string) => void;
}

export const SIGNUP_CONTACT_PHONE_KEY = 'ml_signup_contact_phone';

const ASSENT_REQUIRED = 'Accept the Terms of Service and Privacy Policy to continue.';

interface MethodCopy {
  invalid: string;
  unavailable: string;
  sent: string;
  missingCode: string;
  verified: string;
  assentContext: string;
}

/** Shown when a phone sign-in worked but the number did not reach Phil's line. */
export const PHIL_LINE_NOT_LINKED =
  "You are signed in. We could not connect this number to Phil's text line yet. You can verify it from your workspace.";

/** Copy that differs between the email code and the text code. */
const METHOD_COPY: Record<SignInMethod, MethodCopy> = {
  email: {
    invalid: 'Enter a valid email address to continue.',
    unavailable: 'Email verification is currently unavailable.',
    sent: 'Verification code sent to your inbox.',
    missingCode: 'Enter the verification code sent to your email.',
    verified: 'Email verified.',
    assentContext: 'stakeholder-role-door',
  },
  phone: {
    invalid: 'Enter a valid mobile number to continue. Include the country code outside the US.',
    unavailable: 'Text verification is currently unavailable. Use your email instead.',
    sent: 'Verification code sent by text.',
    missingCode: 'Enter the verification code we texted you.',
    verified: 'Phone verified.',
    assentContext: 'stakeholder-role-door-phone',
  },
};

/**
 * Google, email code and text code sign-in for the create-account page,
 * independent of which door the person walks through. Where they return to
 * after sign-in keeps the door and invite they arrived with, or the bare page
 * when they have none.
 */
export function useStakeholderSignIn(params: StakeholderSignInParams) {
  const { door, initialInviteToken, participation, onSignedIn } = params;
  const toast = useToast();
  const { fetchProfile } = useProfile() as {
    fetchProfile?: (uid?: string | null, opts?: { silent?: boolean }) => Promise<unknown>;
  };
  const { user, signInWithOtp, verifyOtp, signInWithGoogleOAuth } = useAuth() as AuthHookShape;

  const [method, setMethod] = useState<SignInMethod>('email');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhoneValue] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [assentChecked, setAssentChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const copy = METHOD_COPY[method];
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = toSignInPhone(phone);
  /** What the code is checked against: the address or number it was sent to. */
  const identifier =
    method === 'phone' ? normalizedPhone : normalizedEmail.includes('@') ? normalizedEmail : '';

  const returnSearch = door
    ? buildCreateAccountSearchString({ door, inviteToken: initialInviteToken, participation })
    : '';

  const failWith = (msg: string, notifyToast = false) => {
    setErrorMessage(msg);
    if (notifyToast) toast.error(msg);
  };

  const persistPhoneOnFile = () => {
    if (typeof window === 'undefined') return;
    if (normalizedPhone) {
      window.sessionStorage.setItem(SIGNUP_CONTACT_PHONE_KEY, normalizedPhone);
    }
  };

  const handleGoogle = async (): Promise<void> => {
    if (phone.trim() && !normalizedPhone) {
      failWith(METHOD_COPY.phone.invalid);
      return;
    }
    if (!assentChecked) {
      failWith(ASSENT_REQUIRED);
      return;
    }
    if (!signInWithGoogleOAuth) {
      failWith('Google sign-in is currently unavailable. Use your email instead.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      persistPhoneOnFile();
      window.sessionStorage.setItem(GOOGLE_ASSENT_KEY, '1');
      const res = await signInWithGoogleOAuth({ redirectPath: `/create-account${returnSearch}` });
      if (res?.error) {
        window.sessionStorage.removeItem(GOOGLE_ASSENT_KEY);
        failWith(res.friendlyError || res.error.message || 'Could not start Google sign-in.', true);
        setBusy(false);
      }
      // On success the browser is leaving for Google, so busy stays on until the page unloads.
    } catch (err) {
      window.sessionStorage.removeItem(GOOGLE_ASSENT_KEY);
      failWith(err instanceof Error ? err.message : 'Could not start Google sign-in.', true);
      setBusy(false);
    }
  };

  const handleSendOtp = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!identifier) {
      failWith(copy.invalid);
      return;
    }
    if (method === 'email' && phone.trim() && !normalizedPhone) {
      failWith(METHOD_COPY.phone.invalid);
      return;
    }
    if (!assentChecked) {
      failWith(ASSENT_REQUIRED);
      return;
    }
    if (!signInWithOtp) {
      failWith(copy.unavailable);
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      persistPhoneOnFile();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const res = await signInWithOtp(
        method === 'phone'
          ? { phone: identifier }
          : {
              email: identifier,
              options: {
                shouldCreateUser: true,
                emailRedirectTo: `${origin}/create-account${returnSearch}`,
              },
            },
      );
      if (res?.error) {
        failWith(
          res.friendlyError || res.error.message || 'Could not send verification code.',
          true,
        );
        return;
      }
      if (method === 'email') setEmail(identifier);
      setOtpSent(true);
      toast.info(copy.sent);
    } catch (err) {
      failWith(err instanceof Error ? err.message : 'Could not send verification code.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const trimmedCode = otpCode.trim();
    if (!trimmedCode) {
      failWith(copy.missingCode);
      return;
    }
    if (!identifier) {
      failWith(copy.invalid);
      return;
    }
    if (!verifyOtp) {
      failWith('Verification service is currently unavailable.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await verifyOtp(identifier, trimmedCode, method === 'phone' ? 'sms' : 'email');
      if (res?.error) {
        failWith(res.friendlyError || res.error.message || 'Invalid or expired code.', true);
        return;
      }
      const uid = res?.data?.user?.id?.trim() ?? '';
      if (!uid) {
        failWith('Could not verify your session. Request a new code and try again.', true);
        return;
      }
      await legalAssentApi.recordSignupAssent(uid, copy.assentContext).catch(() => null);
      if (method === 'phone') void linkPhoneToPhilLine();
      await fetchProfile?.(uid, { silent: true });
      toast.success(copy.verified);
      onSignedIn(uid);
    } catch (err) {
      failWith(err instanceof Error ? err.message : 'Verification failed.', true);
    } finally {
      setBusy(false);
    }
  };

  /**
   * The texted code already proved this number, so it goes on Phil's line
   * without a second one. Runs beside the rest of sign-in and never blocks
   * it: a number another account holds, or a failed call, leaves the person
   * signed in and tells them where to finish.
   */
  const linkPhoneToPhilLine = async () => {
    const result = await verificationSelfApi.linkSessionPhone().catch(() => null);
    if (!result || result.error) toast.info(PHIL_LINE_NOT_LINKED);
  };

  /** Back to the address or number field, keeping what was typed. */
  const resetOtpEmail = () => {
    setOtpSent(false);
    setOtpCode('');
    setErrorMessage(null);
  };

  const switchMethod = (next: SignInMethod) => {
    setMethod(next);
    resetOtpEmail();
  };

  return {
    method,
    switchMethod,
    email,
    setEmail,
    phone,
    setPhone: (value: string) => setPhoneValue(formatSignInPhoneInput(value)),
    /** The address or number shown beside the code field. */
    destination: method === 'phone' ? phone : email,
    otpCode,
    setOtpCode,
    otpSent,
    assentChecked,
    setAssentChecked,
    busy,
    errorMessage,
    handleGoogle,
    handleSendOtp,
    handleVerifyOtp,
    resetOtpEmail,
  };
}
