import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, EmailCode } from './BaseLayout.tsx';

/**
 * Code-based Supabase Auth email (reauthentication / one-time passcode). Shows
 * the OTP prominently with no action link, sharing the branded BaseLayout chrome.
 */
export interface AuthCodeEmailProps {
  formattedToken: string;
}

export function AuthCodeEmail({ formattedToken }: AuthCodeEmailProps) {
  return (
    <BaseLayout previewText="Your Mind Light verification code.">
      <EmailHeading>Your verification code</EmailHeading>
      <EmailText>
        Enter this code to continue. For your security it expires shortly and can only be used once.
      </EmailText>
      <EmailCode>{formattedToken}</EmailCode>
      <EmailText>If you did not request this code, you can safely ignore this email.</EmailText>
    </BaseLayout>
  );
}

AuthCodeEmail.PreviewProps = { formattedToken: '123 456' } as AuthCodeEmailProps;

export default AuthCodeEmail;
