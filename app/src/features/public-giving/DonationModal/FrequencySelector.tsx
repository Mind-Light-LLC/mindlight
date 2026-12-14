import React from 'react';
import type { GivingInterval } from '@api/domains/publicGiving';
import { FREQUENCY_OPTIONS } from './constants';

interface FrequencySelectorProps {
  frequency: GivingInterval;
  setFrequency: (value: GivingInterval) => void;
}

/**
 * Gift cadence for the discovery-map donation modal.
 *
 * A radiogroup rather than four buttons: the options are mutually exclusive and
 * a screen reader should announce "2 of 4", not four unrelated controls. Styling
 * follows `AmountSelector`, which sits directly above it.
 */
const FrequencySelector = ({ frequency, setFrequency }: FrequencySelectorProps) => {
  return (
    <div
      role="radiogroup"
      aria-label="Gift frequency"
      style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}
    >
      {FREQUENCY_OPTIONS.map((option) => {
        const active = frequency === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setFrequency(option.value)}
            style={{
              flex: '1 1 calc(25% - 0.5rem)',
              minHeight: '44px',
              padding: '0.6rem 0.4rem',
              borderRadius: '8px',
              border: active ? '2px solid #D4AF37' : '1px solid #333',
              background: active ? '#D4AF37' : 'transparent',
              fontWeight: 'bold',
              color: active ? '#000' : '#888',
              cursor: 'pointer',
              fontFamily: 'Manrope, sans-serif',
              fontSize: '0.82rem',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};

export default FrequencySelector;
