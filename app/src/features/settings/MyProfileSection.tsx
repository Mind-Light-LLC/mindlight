import React, { type CSSProperties } from 'react';
import { Briefcase, Mail, Phone, User } from 'lucide-react';
import ImageCropModal from '@components/ui/ImageCropModal';
import { useMyProfileSection } from './hooks/useMyProfileSection';
import { MyProfileHeroCard } from './components/MyProfileHeroCard';
import { MyProfilePhotoSheet } from './components/MyProfilePhotoSheet';
import { MyProfileTabsBar } from './components/MyProfileTabsBar';
import {
  MyProfileAboutPanel,
  MyProfileEmergencyPanel,
  MyProfileWorkPanel,
} from './components/MyProfileSectionPanels';
import { SettingsField, SettingsGroup, SettingsSaveBar, SETTINGS_THEME as T } from './shell';

void MyProfileTabsBar;
void MyProfileAboutPanel;
void MyProfileWorkPanel;
void MyProfileEmergencyPanel;

const FIELD_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
  gap: '1.1rem',
  padding: '1.1rem 0',
};

const MyProfileSection = () => {
  const {
    loading,
    saving,
    profile,
    handleChange,
    handleSave,
    cropFile,
    setCropFile,
    showPhotoOptions,
    setShowPhotoOptions,
    fileInputRef,
    handleFileSelect,
    handleCropComplete,
    removeAvatar,
    isDirty,
  } = useMyProfileSection();

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem', color: T.muted }}>Loading profile...</div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      <MyProfileHeroCard
        fullName={profile.full_name}
        email={profile.email}
        avatarUrl={profile.avatar_url}
        onOpenPhoto={() => setShowPhotoOptions(true)}
      />

      <input
        type="file"
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        style={{ display: 'none' }}
        onChange={handleFileSelect}
      />

      <SettingsGroup title="Details">
        <div style={FIELD_GRID}>
          <SettingsField
            label="Full name"
            icon={<User size={13} aria-hidden />}
            value={profile.full_name}
            onChange={(value) => handleChange('full_name', value)}
            placeholder="Your full name"
          />
          <SettingsField
            label="Email"
            icon={<Mail size={13} aria-hidden />}
            type="email"
            value={profile.email}
            onChange={() => {}}
            readOnly
          />
          <SettingsField
            label="Phone"
            icon={<Phone size={13} aria-hidden />}
            type="tel"
            value={profile.phone}
            onChange={(value) => handleChange('phone', value)}
            placeholder="(555) 123-4567"
          />
          <SettingsField
            label="Role or title"
            icon={<Briefcase size={13} aria-hidden />}
            value={profile.job_title}
            onChange={(value) => handleChange('job_title', value)}
            placeholder="Executive Director"
          />
        </div>
      </SettingsGroup>

      <SettingsSaveBar
        dirty={isDirty}
        saving={saving}
        saved={false}
        onSave={() => void handleSave()}
        saveLabel="Save changes"
      />

      <MyProfilePhotoSheet
        open={showPhotoOptions}
        onClose={() => setShowPhotoOptions(false)}
        avatarUrl={profile.avatar_url}
        saving={saving}
        onPickFile={() => fileInputRef.current?.click()}
        onRemovePhoto={removeAvatar}
      />

      <ImageCropModal
        file={cropFile}
        onCrop={handleCropComplete}
        onClose={() => setCropFile(null)}
        cropSize={512}
        title="Crop profile picture"
      />
    </div>
  );
};

export default MyProfileSection;
