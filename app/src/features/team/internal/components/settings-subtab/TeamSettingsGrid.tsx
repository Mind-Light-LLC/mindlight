import React from 'react';
import { Users, Bell, Flag, ShieldCheck } from 'lucide-react';
import { ToggleSwitch } from '../settings/ToggleSwitch';
import { SETTING_LABELS } from './constants';
import { TOGGLE_KEYS } from './teamSettingsBag';

// Four copies of the same card diverge the moment one of them gains a prop, and
// threading `disabled` through them was exactly that moment. Labels come from
// SETTING_LABELS so the card and the save toast can never disagree.
const CARDS = {
  selfRegister: { icon: Users, desc: 'Allow public portal registration' },
  requireApproval: { icon: ShieldCheck, desc: 'Admins must vet new volunteers' },
  emailNotifs: { icon: Bell, desc: 'Daily summary digests for team' },
  dataExport: { icon: Flag, desc: 'Allow standard users to export CSVs' },
};

const TeamSettingsGrid = ({ toggles, onToggle, disabled = false }) => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '1rem',
        marginBottom: '2.5rem',
      }}
    >
      {TOGGLE_KEYS.map((key) => {
        const { icon: Icon, desc } = CARDS[key];
        const label = SETTING_LABELS[key];
        return (
          <div
            key={key}
            style={{
              padding: '1.25rem',
              background: 'var(--ml-color-surface-card, #fff)',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
              borderRadius: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <Icon size={16} color="#888" />
              <ToggleSwitch
                enabled={toggles[key]}
                onToggle={() => onToggle(key)}
                size="small"
                disabled={disabled}
                ariaLabel={label}
              />
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                }}
              >
                {label}
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  marginTop: '0.2rem',
                }}
              >
                {desc}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default TeamSettingsGrid;
