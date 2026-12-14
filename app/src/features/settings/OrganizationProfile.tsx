import React from 'react';
import MyProfileSection from './MyProfileSection';
import { SettingsPanelHeader, SETTINGS_THEME as T } from './shell';

type OrganizationProfileProps = {
  /** Return to the settings home. Omitted when Profile is itself the home panel. */
  onBack?: () => void;
};

const OrganizationProfile: React.FC<OrganizationProfileProps> = () => {
  return (
    <div style={{ width: '100%', paddingBottom: '3rem', fontFamily: T.font }}>
      <SettingsPanelHeader title="My profile" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <MyProfileSection />
      </div>
    </div>
  );
};

export default OrganizationProfile;
