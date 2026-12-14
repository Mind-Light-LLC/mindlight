import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, HighlightBox } from './BaseLayout.tsx';

export interface ClaimRejectionEmailProps {
  claimantName: string;
  organizationName: string;
  reason: string;
}

export function ClaimRejectionEmail({
  claimantName,
  organizationName,
  reason,
}: ClaimRejectionEmailProps) {
  return (
    <BaseLayout previewText={`An update on your claim for ${organizationName}.`}>
      <EmailHeading>Hello {claimantName},</EmailHeading>
      <EmailText>
        Thank you for your interest in joining Mind Light. Unfortunately, we were unable to approve
        your claim for <strong>{organizationName}</strong> at this time.
      </EmailText>
      <HighlightBox>
        <strong>Reason:</strong> {reason}
      </HighlightBox>
      <EmailText>
        If you believe this was a mistake, you can submit a new claim with additional documentation
        from your dashboard.
      </EmailText>
      <EmailText>The Mind Light Team</EmailText>
    </BaseLayout>
  );
}

ClaimRejectionEmail.PreviewProps = {
  claimantName: 'Jordan',
  organizationName: 'Helping Hands Initiative',
  reason: 'The EIN provided did not match IRS records.',
} as ClaimRejectionEmailProps;

export default ClaimRejectionEmail;
