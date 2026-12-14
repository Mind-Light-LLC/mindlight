import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, EmailButton } from './BaseLayout.tsx';

export interface ClaimApprovalEmailProps {
  claimantName: string;
  organizationName: string;
  dashboardUrl?: string;
}

export function ClaimApprovalEmail({
  claimantName,
  organizationName,
  dashboardUrl = 'https://mindlight.studio/dashboard-v2',
}: ClaimApprovalEmailProps) {
  return (
    <BaseLayout previewText={`Your claim for ${organizationName} has been approved.`}>
      <EmailHeading>Congratulations, {claimantName}!</EmailHeading>
      <EmailText>
        Your claim for <strong>{organizationName}</strong> has been approved.
      </EmailText>
      <EmailText>
        You now have full administrative access to your organization&rsquo;s dashboard. You can
        begin configuring your programs, team permissions, and integrations immediately.
      </EmailText>
      <EmailButton href={dashboardUrl}>Access Dashboard</EmailButton>
      <EmailText>The Mind Light Team</EmailText>
    </BaseLayout>
  );
}

/** Sample data for the `email dev` preview gallery (react-email reads this static). */
ClaimApprovalEmail.PreviewProps = {
  claimantName: 'Jordan',
  organizationName: 'Helping Hands Initiative',
} as ClaimApprovalEmailProps;

export default ClaimApprovalEmail;
