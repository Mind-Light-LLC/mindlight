import React from 'react';
import ContactDetails from '../components/crm/contact-card-modal/ContactDetails';
import GivingStats from '../components/crm/contact-card-modal/GivingStats';
import ProfileSummary from './ProfileSummary';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';

interface ProfileIdentityProps {
  donor: any;
  nonprofitId?: string;
}

const cardStyle: React.CSSProperties = {
  background: 'var(--ml-color-surface-card, #fff)',
  border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
  borderRadius: '16px',
  padding: '1.5rem 1.6rem',
};

/**
 * LEFT column of the donor profile: contact details, the giving stat strip,
 * and the locally-generated "Story so far" summary.
 */
const ProfileIdentity = ({ donor, nonprofitId }: ProfileIdentityProps) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={cardStyle}>
        <ContactDetails selectedDonor={donor} />
        <GivingStats selectedDonor={donor} />
      </div>
      <ProfileSummary donor={donor} nonprofitId={nonprofitId} />
    </div>
  );
};

export default ProfileIdentity;
