import React from 'react';
import { colors } from '@styles/tokens';
import { PROVENANCE_DRIVERS, PROVENANCE_DRIVER_LABELS } from '../types';
import type { ProvenanceDriver } from '../types';
import { chipBaseStyle, controlLabelStyle } from './controlStyles';

/**
 * Optional multi-select over the closed five-driver provenance vocabulary
 * ("what is driving this"). Toggling a chip adds or removes its driver. An empty
 * selection is valid. Each chip is a real button with `aria-pressed`, so the row
 * is keyboard operable.
 */
export interface ProvenanceChipRowProps {
  value: ProvenanceDriver[];
  onChange: (value: ProvenanceDriver[]) => void;
  label?: string;
  accent?: string;
}

export function ProvenanceChipRow({
  value,
  onChange,
  label = 'What is driving this?',
  accent = colors.successDark,
}: ProvenanceChipRowProps): JSX.Element {
  const toggle = (driver: ProvenanceDriver): void => {
    onChange(value.includes(driver) ? value.filter((d) => d !== driver) : [...value, driver]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <span style={controlLabelStyle}>{label}</span>
      <div
        role="group"
        aria-label={label}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {PROVENANCE_DRIVERS.map((driver) => {
          const pressed = value.includes(driver);
          return (
            <button
              key={driver}
              type="button"
              aria-pressed={pressed}
              onClick={() => toggle(driver)}
              style={
                pressed
                  ? { ...chipBaseStyle, borderColor: accent, color: accent, fontWeight: 700 }
                  : chipBaseStyle
              }
            >
              {PROVENANCE_DRIVER_LABELS[driver]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
