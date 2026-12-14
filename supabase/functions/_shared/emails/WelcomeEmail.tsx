import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, EmailButton } from './BaseLayout.tsx';

export interface WelcomeEmailProps {
  name?: string;
  dashboardUrl?: string;
}

export function WelcomeEmail({
  name,
  dashboardUrl = 'https://mindlight.studio/dashboard-v2',
}: WelcomeEmailProps) {
  return (
    <BaseLayout previewText="Welcome to Mind Light.">
      <EmailHeading>Welcome to Mind Light, {name || 'Friend'}!</EmailHeading>
      <EmailText>We&rsquo;re thrilled to have you join our community.</EmailText>
      <EmailText>
        Your account has been successfully created. You can now explore the platform, search for
        organizations, and start making an impact.
      </EmailText>
      <EmailButton href={dashboardUrl}>Go to Dashboard</EmailButton>
      <EmailText>The Mind Light Team</EmailText>
    </BaseLayout>
  );
}

WelcomeEmail.PreviewProps = { name: 'Jordan' } as WelcomeEmailProps;

export default WelcomeEmail;
