import React from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { SettingsCtaButton } from '../settingsUi';
import { SETTINGS_THEME as T } from '../../shell';

export type CalibrationSaveBarProps = {
  isSaving: boolean;
  saveSuccess: boolean;
  onSave: () => void;
};

/**
 * Save control for the Configuration tab. Sits on the canvas below the last
 * section rather than inside a card, so it belongs to the whole tab rather than
 * to whichever section happens to be last.
 */
export const CalibrationSaveBar: React.FC<CalibrationSaveBarProps> = ({
  isSaving,
  saveSuccess,
  onSave,
}) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: '1rem',
      flexWrap: 'wrap',
    }}
  >
    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: T.muted }}>
      Saved to your account
    </span>
    <SettingsCtaButton
      type="button"
      variant={saveSuccess ? 'emerald' : 'primary'}
      size="compact"
      onClick={onSave}
      disabled={isSaving || saveSuccess}
      icon={
        isSaving ? (
          <Loader2 size={16} className="animate-spin" aria-hidden />
        ) : saveSuccess ? (
          <Check size={16} aria-hidden />
        ) : (
          <Save size={16} aria-hidden />
        )
      }
    >
      {isSaving ? 'Saving…' : saveSuccess ? 'Saved' : 'Save changes'}
    </SettingsCtaButton>
  </div>
);
