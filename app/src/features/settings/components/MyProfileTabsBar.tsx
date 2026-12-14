import React from 'react';
import { motion } from 'framer-motion';
import type { MyProfileTab } from '../hooks/useMyProfileSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

const tabs: { id: MyProfileTab; label: string }[] = [
  { id: 'about', label: 'About you' },
  { id: 'work', label: 'Work' },
  { id: 'emergency', label: 'Emergency' },
];

type Props = {
  active: MyProfileTab;
  onChange: (t: MyProfileTab) => void;
};

export function MyProfileTabsBar({ active, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Profile sections"
      style={{
        display: 'flex',
        gap: '0.25rem',
        padding: '0.35rem',
        background: T.surface,
        borderRadius: '14px',
        marginBottom: '1.5rem',
      }}
    >
      {tabs.map((t) => {
        const isOn = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isOn}
            onClick={() => onChange(t.id)}
            style={{
              flex: 1,
              position: 'relative',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              padding: '0.55rem 0.5rem',
              fontSize: '0.78rem',
              fontWeight: isOn ? 800 : 600,
              color: isOn ? T.ink : T.muted,
              borderRadius: '10px',
              zIndex: 1,
              transition: 'color 0.15s ease',
            }}
          >
            {isOn && (
              <motion.div
                layoutId="profile-tab-pill"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: T.card,
                  borderRadius: '10px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                  zIndex: -1,
                }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              />
            )}
            <span style={{ position: 'relative' }}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
