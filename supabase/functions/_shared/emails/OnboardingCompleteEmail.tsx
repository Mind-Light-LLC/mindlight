import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, EmailButton, HighlightBox } from './BaseLayout.tsx';

export interface OnboardingCompleteEmailProps {
  name?: string;
  organizationName: string;
  dashboardUrl?: string;
  /** Count of programs loaded from the org's website during onboarding. */
  programsCount?: number;
  /** Preformatted latest-990 revenue label (e.g. "$1.2M"), when a filing was found. */
  revenueLabel?: string;
}

/**
 * The "here is what we set up" summary the concierge onboarding sends once the
 * workspace is built. Beyond a generic welcome, it reflects the real work done
 * (programs loaded, 990 pulled, Phil grounded) so the org sees the value before
 * they even open the dashboard. Summary fields are optional; with none provided
 * it degrades to a clean welcome.
 */
export function OnboardingCompleteEmail({
  name,
  organizationName,
  dashboardUrl = 'https://mindlight.studio/dashboard',
  programsCount,
  revenueLabel,
}: OnboardingCompleteEmailProps) {
  const setupLines: string[] = ['Your secure workspace is ready.'];
  if (programsCount && programsCount > 0) {
    setupLines.push(
      `${programsCount} program${programsCount === 1 ? '' : 's'} loaded from your website.`,
    );
  }
  if (revenueLabel) {
    setupLines.push(`Your latest IRS 990 pulled in (${revenueLabel} revenue).`);
  }
  setupLines.push('Phil, your AI partner, is grounded on your mission and ready.');

  return (
    <BaseLayout previewText={`${organizationName} is all set up on Mind Light.`}>
      <EmailHeading>Your workspace is ready</EmailHeading>
      <EmailText>Hi {name || 'there'},</EmailText>
      <EmailText>
        <strong>{organizationName}</strong> is set up on Mind Light. Here is what we put together
        for you:
      </EmailText>
      <HighlightBox>
        {setupLines.map((line, i) => (
          <React.Fragment key={line}>
            {i > 0 ? <br /> : null}
            {`• ${line}`}
          </React.Fragment>
        ))}
      </HighlightBox>
      <EmailText>
        Everything here is a starting point you can edit. Open your dashboard to review it and get
        started with Phil.
      </EmailText>
      <EmailButton href={dashboardUrl}>Open your dashboard</EmailButton>
      <EmailText>The Mind Light Team</EmailText>
    </BaseLayout>
  );
}

OnboardingCompleteEmail.PreviewProps = {
  name: 'Jordan',
  organizationName: 'Helping Hands Initiative',
  programsCount: 4,
  revenueLabel: '$1.2M',
} as OnboardingCompleteEmailProps;

export default OnboardingCompleteEmail;
