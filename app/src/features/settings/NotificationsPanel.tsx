import React, { useState } from 'react';
import { useToast } from '@components/ui/Toast';
import { SettingsBackButton, SettingsToggle } from './components/settingsUi';
import { SettingsGroup, SettingsPanelHeader, SettingsRow, SETTINGS_THEME as T } from './shell';

/**
 * Notifications: where Phil may reach the signed-in person, and when.
 *
 * Half of the former "Scene and notifications" panel (split 2026-10-29); the
 * scene picker is `ViewSettingsPanel`. The storage key is the one the joint
 * panel wrote, so nobody's saved choices change hands in the split.
 */
const NOTIFICATIONS_STORAGE_KEY = 'ml-scene-notifications';

type NotificationPrefs = {
  philMayText: boolean;
  dailyNote: boolean;
  emailInsteadOfText: boolean;
  quietHours: boolean;
};

const DEFAULT_PREFS: NotificationPrefs = {
  philMayText: true,
  dailyNote: true,
  emailInsteadOfText: false,
  quietHours: true,
};

function readStoredPrefs(): NotificationPrefs {
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      philMayText:
        typeof parsed.philMayText === 'boolean' ? parsed.philMayText : DEFAULT_PREFS.philMayText,
      dailyNote: typeof parsed.dailyNote === 'boolean' ? parsed.dailyNote : DEFAULT_PREFS.dailyNote,
      emailInsteadOfText:
        typeof parsed.emailInsteadOfText === 'boolean'
          ? parsed.emailInsteadOfText
          : DEFAULT_PREFS.emailInsteadOfText,
      quietHours:
        typeof parsed.quietHours === 'boolean' ? parsed.quietHours : DEFAULT_PREFS.quietHours,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export type NotificationsPanelProps = {
  onBack?: () => void;
};

const NotificationsPanel: React.FC<NotificationsPanelProps> = ({ onBack }) => {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => readStoredPrefs());
  const toast = useToast();

  const updatePref = (key: keyof NotificationPrefs) => (value: boolean) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    try {
      window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore storage errors */
    }
    toast.success('Notification preferences saved.');
  };

  return (
    <div style={{ width: '100%', paddingBottom: '2.5rem', fontFamily: T.font }}>
      {onBack && <SettingsBackButton onClick={onBack} />}

      <SettingsPanelHeader
        title="Notifications"
        description="Where Phil may reach you, and when. Personal to you."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SettingsGroup
          title="Where Phil may reach you"
          description="Control how and when Phil sends approvals, daily notes, and updates."
        >
          <SettingsRow
            first
            label="Phil may text me"
            description="Approvals, questions and what he did. Replies count as approvals where Routing allows."
            control={
              <SettingsToggle
                checked={prefs.philMayText}
                onChange={updatePref('philMayText')}
                label="Phil may text me"
              />
            }
          />
          <SettingsRow
            label="Daily note at 8 am"
            description="One text: what needs you today."
            control={
              <SettingsToggle
                checked={prefs.dailyNote}
                onChange={updatePref('dailyNote')}
                label="Daily note at 8 am"
              />
            }
          />
          <SettingsRow
            label="Email instead of text"
            description="For anything Phil would otherwise text."
            control={
              <SettingsToggle
                checked={prefs.emailInsteadOfText}
                onChange={updatePref('emailInsteadOfText')}
                label="Email instead of text"
              />
            }
          />
          <SettingsRow
            label="Quiet hours, 9 pm to 7 am"
            description="Phil waits unless something is overdue."
            control={
              <SettingsToggle
                checked={prefs.quietHours}
                onChange={updatePref('quietHours')}
                label="Quiet hours, 9 pm to 7 am"
              />
            }
          />
        </SettingsGroup>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={handleSave}
            style={{
              padding: '0.55rem 1.25rem',
              borderRadius: T.radiusPill,
              border: `1px solid ${T.gold}`,
              background: T.goldSoft,
              color: T.ink,
              fontFamily: T.font,
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotificationsPanel;
