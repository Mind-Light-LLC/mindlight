import * as React from 'react';
import { BaseLayout, EmailHeading, EmailText, EmailButton } from './BaseLayout.tsx';
import { humanInviteRoleLabel } from './roleLabel.ts';

export interface TeamInviteEmailProps {
  nonprofitName: string;
  inviteUrl: string;
  role: string;
  inviterName: string;
}

export function TeamInviteEmail({
  nonprofitName,
  inviteUrl,
  role,
  inviterName,
}: TeamInviteEmailProps) {
  // `renderByName` hands templates an untyped JSON object, and `email export`
  // renders every template with no props at all, so `role` can be absent at
  // runtime despite the prop type.
  const roleLabel = humanInviteRoleLabel(role);
  return (
    <BaseLayout previewText={`${inviterName} invited you to join ${nonprofitName} on Mind Light.`}>
      <EmailHeading>You&rsquo;re invited to join {nonprofitName}</EmailHeading>
      <EmailText>Hello!</EmailText>
      <EmailText>
        <strong>{inviterName}</strong> has invited you to join the team at{' '}
        <strong>{nonprofitName}</strong> as a <strong>{roleLabel}</strong>.
      </EmailText>
      <EmailText>
        By joining, you&rsquo;ll be able to collaborate on programs, manage grants, and contribute
        to your organization&rsquo;s mission through our agentic tools.
      </EmailText>
      <EmailButton href={inviteUrl}>Accept Invitation</EmailButton>
      <EmailText>
        If you don&rsquo;t have an account yet, you&rsquo;ll be able to create one after clicking
        the link above.
      </EmailText>
      <EmailText>The Mind Light Team</EmailText>
    </BaseLayout>
  );
}

TeamInviteEmail.PreviewProps = {
  nonprofitName: 'Helping Hands Initiative',
  inviteUrl: 'https://mindlight.studio/invite/sample-token',
  role: 'program_director',
  inviterName: 'Alex Rivera',
} as TeamInviteEmailProps;

export default TeamInviteEmail;
