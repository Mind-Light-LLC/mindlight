import React from 'react';
import SettingSwitch from '@components/ui/SettingSwitch';

export const ToggleSwitch = ({
  enabled,
  onToggle,
  size = 'default',
  disabled = false,
  ariaLabel,
}) => (
  <SettingSwitch
    checked={enabled}
    onChange={() => onToggle()}
    size={size === 'small' ? 'sm' : 'md'}
    disabled={disabled}
    activeColor="linear-gradient(135deg, var(--ml-color-accent-gold), #B8860B)"
    ariaLabel={ariaLabel || 'Toggle team setting'}
  />
);
