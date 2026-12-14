import * as React from 'react';
import { Link } from '@react-email/components';
import { BaseLayout, EmailHeading, EmailText, EmailButton, EmailCode } from './BaseLayout.tsx';

/**
 * Supabase Auth action emails (signup confirm, sign-in code, password recovery,
 * team invite, email change).
 *
 * Deliverability + Safe Links posture:
 * - Sign-in (`magiclink`) with a one-time code renders ONLY the 6-digit code
 *   and deliberately omits `confirmationUrl`. Every sign-in surface in Mind
 *   Light prompts for the 6-digit code, and including the `/auth/v1/verify` URL
 *   allows Microsoft Defender Safe Links (Outlook / M365), Proofpoint, and
 *   Mimecast link scanners to pre-fetch and consume the single-use token before
 *   the recipient reads the message. Omitting the button table also keeps the
 *   message out of Gmail Updates/Promotions and Outlook Other.
 * - Signup (`signup`) and email change (`email_change`) with a token lead with
 *   the 6-digit code first and keep a plain fallback link below for dashboard
 *   verification banners that have no OTP dialog open.
 * - Password recovery (`recovery`) and team invitations (`invite`) remain
 *   link-primary.
 */
export type AuthActionKind = 'signup' | 'magiclink' | 'recovery' | 'invite' | 'email_change';

export interface AuthActionEmailProps {
  kind?: AuthActionKind;
  confirmationUrl?: string;
  /** One-time verification code formatted for display (e.g. "482 910"). */
  formattedToken?: string;
}

const COPY: Record<
  AuthActionKind,
  {
    preview: string;
    heading: string;
    intro: string;
    codeIntro: string;
    cta: string;
    footer: string;
  }
> = {
  signup: {
    preview: 'Your Mind Light verification code.',
    heading: 'Confirm your email',
    intro:
      'Welcome to Mind Light. Confirm your email address to activate your account and get started.',
    codeIntro:
      'Welcome to Mind Light. Enter this verification code to confirm your email address and activate your account.',
    cta: 'Confirm email address',
    footer: 'If you did not create a Mind Light account, you can safely ignore this email.',
  },
  magiclink: {
    preview: 'Your Mind Light verification code.',
    heading: 'Sign in to Mind Light',
    intro:
      'Use the link below to securely sign in to your Mind Light dashboard. For your security this link expires shortly and can only be used once.',
    codeIntro:
      'Enter this verification code in Mind Light to sign in. For your security it expires shortly and can only be used once.',
    cta: 'Sign in to Mind Light',
    footer: 'If you did not request this code, you can safely ignore this email.',
  },
  recovery: {
    preview: 'Reset your Mind Light password.',
    heading: 'Reset your password',
    intro:
      'We received a request to reset the password on your Mind Light account. Choose a new password using the button below. This link expires shortly.',
    codeIntro:
      'We received a request to reset the password on your Mind Light account. Use the verification code or button below to continue.',
    cta: 'Reset password',
    footer:
      'If you did not request a password reset, you can safely ignore this email. Your password will not change.',
  },
  invite: {
    preview: 'You have been invited to a team on Mind Light.',
    heading: 'You have been invited',
    intro:
      'You have been invited to join a team on Mind Light. Accept the invitation below to set up your account and get started.',
    codeIntro:
      'You have been invited to join a team on Mind Light. Enter the verification code or accept the invitation below to get started.',
    cta: 'Accept invitation',
    footer: 'If you were not expecting this invitation, you can safely ignore this email.',
  },
  email_change: {
    preview: 'Confirm your new email address for Mind Light.',
    heading: 'Confirm your new email',
    intro:
      'Confirm this address to finish updating the email on your Mind Light account. Until you confirm, your current email stays in place.',
    codeIntro:
      'Enter this verification code to finish updating the email on your Mind Light account. Until you confirm, your current email stays in place.',
    cta: 'Confirm new email',
    footer: 'If you did not request this change, please contact support right away.',
  },
};

export function AuthActionEmail({
  kind = 'magiclink',
  confirmationUrl = '',
  formattedToken,
}: AuthActionEmailProps) {
  const resolvedKind: AuthActionKind = kind in COPY ? kind : 'magiclink';
  const copy = COPY[resolvedKind];
  const hasToken = typeof formattedToken === 'string' && formattedToken.trim().length > 0;
  const hasUrl = typeof confirmationUrl === 'string' && confirmationUrl.trim().length > 0;

  if (resolvedKind === 'magiclink' && hasToken) {
    return (
      <BaseLayout previewText={`Your Mind Light verification code is ${formattedToken}.`}>
        <EmailHeading>Your verification code</EmailHeading>
        <EmailText>{copy.codeIntro}</EmailText>
        <EmailCode>{formattedToken}</EmailCode>
        <EmailText>{copy.footer}</EmailText>
      </BaseLayout>
    );
  }

  if ((resolvedKind === 'signup' || resolvedKind === 'email_change') && hasToken) {
    return (
      <BaseLayout previewText={`Your Mind Light verification code is ${formattedToken}.`}>
        <EmailHeading>{copy.heading}</EmailHeading>
        <EmailText>{copy.codeIntro}</EmailText>
        <EmailCode>{formattedToken}</EmailCode>
        {hasUrl ? (
          <EmailText>
            Or confirm directly:{' '}
            <Link href={confirmationUrl} style={{ color: '#1a1a1a', textDecoration: 'underline' }}>
              {confirmationUrl}
            </Link>
          </EmailText>
        ) : null}
        <EmailText>{copy.footer}</EmailText>
      </BaseLayout>
    );
  }

  return (
    <BaseLayout previewText={copy.preview}>
      <EmailHeading>{copy.heading}</EmailHeading>
      <EmailText>{copy.intro}</EmailText>
      {hasUrl ? <EmailButton href={confirmationUrl}>{copy.cta}</EmailButton> : null}
      {hasToken ? (
        <>
          <EmailText>Or enter this one-time code:</EmailText>
          <EmailCode>{formattedToken}</EmailCode>
        </>
      ) : null}
      <EmailText>{copy.footer}</EmailText>
    </BaseLayout>
  );
}

AuthActionEmail.PreviewProps = {
  kind: 'recovery',
  confirmationUrl: 'https://mindlight.studio/auth/confirm?token=preview',
  formattedToken: '123 456',
} as AuthActionEmailProps;

export default AuthActionEmail;
