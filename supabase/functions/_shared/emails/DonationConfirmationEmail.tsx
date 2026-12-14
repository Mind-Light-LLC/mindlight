import * as React from 'react';
import { Link } from '@react-email/components';
import { BaseLayout, EmailHeading, EmailText, HighlightBox, brand } from './BaseLayout.tsx';

/**
 * Donation confirmation (NOT a tax receipt). Honest-framing rule: this email
 * confirms the donation details and nothing more; tax-receipt language is a
 * counsel question and must not appear here. Sent by the outbox dispatcher's
 * donor_confirmation_email reaction for platform Stripe donations only.
 */
export interface DonationConfirmationEmailProps {
  organizationName: string;
  /** Pre-formatted, e.g. "$25.00". */
  amountFormatted: string;
  /** Pre-formatted date, e.g. "2026-06-10". */
  donatedAtFormatted: string;
  linkUrl: string;
  /**
   * What the organization's jurisdiction requires this confirmation to carry
   * (T387-b). Null when the packs required nothing. The statements are the
   * statutes' own words, verbatim, from the jurisdiction packs.
   */
  acknowledgment?: DonationAcknowledgmentProps | null;
}

export interface DonationAcknowledgmentProps {
  goodsOrServicesStatement: string;
  statements: string[];
  contactLine: string | null;
  registrationLine: string | null;
}

const goldLink: React.CSSProperties = { color: brand.gold, fontWeight: 600 };

export function DonationConfirmationEmail({
  organizationName,
  amountFormatted,
  donatedAtFormatted,
  linkUrl,
  acknowledgment = null,
}: DonationConfirmationEmailProps) {
  return (
    <BaseLayout
      previewText={`Your ${amountFormatted} donation to ${organizationName} went through.`}
    >
      <EmailText>Thank you.</EmailText>
      <EmailHeading>{organizationName}</EmailHeading>
      <EmailText>
        This confirms your donation of <strong>{amountFormatted}</strong> to {organizationName} on{' '}
        {donatedAtFormatted}. Your gift goes directly to the organization.
      </EmailText>
      {acknowledgment ? (
        <EmailText>
          {acknowledgment.goodsOrServicesStatement}
          {acknowledgment.registrationLine ? ` ${acknowledgment.registrationLine}.` : ''}
        </EmailText>
      ) : null}
      {acknowledgment?.statements.map((statement) => (
        <EmailText key={statement}>
          {statement}
          {acknowledgment.contactLine ? ` ${acknowledgment.contactLine}.` : ''}
        </EmailText>
      ))}
      <HighlightBox>
        For tax documentation, please contact {organizationName} directly; they are the recipient of
        record for your gift.
      </HighlightBox>
      <EmailText>
        <Link href={linkUrl} style={goldLink}>
          Explore Mind Light
        </Link>
      </EmailText>
    </BaseLayout>
  );
}

DonationConfirmationEmail.PreviewProps = {
  organizationName: 'River Valley Food Bank',
  amountFormatted: '$25.00',
  donatedAtFormatted: '2026-06-10',
  linkUrl: 'https://mindlight.studio',
} as DonationConfirmationEmailProps;

export default DonationConfirmationEmail;
