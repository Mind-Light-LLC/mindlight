import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, HighlightBox } from './BaseLayout.tsx';

export interface ContactFormEmailProps {
  name: string;
  email: string;
  organization?: string;
  subject?: string;
  message: string;
}

/** Internal notification sent to the Mind Light inbox when the public contact form is submitted. */
export function ContactFormEmail({
  name,
  email,
  organization,
  subject,
  message,
}: ContactFormEmailProps) {
  return (
    <BaseLayout previewText={`New contact form submission from ${name}.`}>
      <EmailHeading>New website inquiry</EmailHeading>
      <EmailText>
        <strong>Name:</strong> {name}
        <br />
        <strong>Email:</strong> {email}
        <br />
        <strong>Organization:</strong> {organization || 'N/A'}
        <br />
        <strong>Subject:</strong> {subject || 'General Inquiry'}
      </EmailText>
      <HighlightBox>{message}</HighlightBox>
    </BaseLayout>
  );
}

ContactFormEmail.PreviewProps = {
  name: 'Jordan Lee',
  email: 'jordan@example.org',
  organization: 'Helping Hands Initiative',
  subject: 'Partnership question',
  message: 'Hi! We would love to learn more about getting our nonprofit onto Mind Light.',
} as ContactFormEmailProps;

export default ContactFormEmail;
