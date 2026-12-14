import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import type { PhilWorkBuilderDefinition } from '../types';

type WorkBuilderHeaderProps = {
  definition: PhilWorkBuilderDefinition;
  onClose: () => void;
};

export function WorkBuilderHeader({ definition, onClose }: WorkBuilderHeaderProps) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
      <div>
        <div
          style={{
            fontSize: '0.68rem',
            fontWeight: 900,
            color: 'var(--ml-color-text-muted, #8B6C2F)',
          }}
        >
          PHIL WORK BUILDER
        </div>
        <h2
          style={{
            margin: '0.2rem 0',
            fontSize: '1.15rem',
            color: 'var(--ml-color-text-primary, #111827)',
          }}
        >
          {definition.title}
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-primary, #64748b)',
          }}
        >
          {definition.intro}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          border: '1px solid rgba(15,23,42,0.1)',
          background: String(neutralGlass().background),
          cursor: 'pointer',
          fontWeight: 900,
        }}
        aria-label="Close work builder"
      >
        ×
      </button>
    </div>
  );
}
