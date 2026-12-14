import React from 'react';
import { Sparkles } from 'lucide-react';
import { PHIL_AUTONOMY_DESCRIPTIONS, PHIL_AUTONOMY_LABELS, PHIL_AUTONOMY_LEVELS } from '@api';
import { usePhilAutonomySetting } from './usePhilAutonomySetting';

interface PhilAutonomyPanelProps {
  nonprofitId: string | null | undefined;
  canEdit: boolean;
}

const cardStyle: React.CSSProperties = {
  padding: '1.25rem',
  background: 'var(--ml-color-surface-card, #fff)',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
  borderRadius: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
  textAlign: 'left',
};

export function PhilAutonomyPanel({ nonprofitId, canEdit }: PhilAutonomyPanelProps) {
  const { level, select, hasLoaded, saving } = usePhilAutonomySetting(nonprofitId);
  const disabled = !canEdit || !hasLoaded || saving || !nonprofitId;

  return (
    <section style={{ marginBottom: '2.5rem' }} aria-labelledby="phil-autonomy-heading">
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}
      >
        <Sparkles size={16} color="var(--ml-color-accent-gold)" />
        <h4
          id="phil-autonomy-heading"
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            letterSpacing: '0.4px',
          }}
        >
          Phil autonomy
        </h4>
      </div>
      <p
        style={{
          fontSize: '0.75rem',
          color: 'var(--ml-color-text-muted, #888)',
          margin: '0 0 1rem',
          lineHeight: 1.5,
          maxWidth: '640px',
        }}
      >
        How far Phil may commit workspace writes without waiting for approval. Money, donor, and
        grant actions always wait, at every level.
        {canEdit
          ? ''
          : ' Only leadership can change this. The current level still applies to everyone.'}
      </p>
      <div
        role="radiogroup"
        aria-labelledby="phil-autonomy-heading"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '1rem',
        }}
      >
        {PHIL_AUTONOMY_LEVELS.map((option) => {
          const selected = level === option;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={PHIL_AUTONOMY_LABELS[option]}
              disabled={disabled}
              onClick={() => void select(option)}
              style={{
                ...cardStyle,
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled && !selected ? 0.7 : 1,
                borderColor: selected
                  ? 'var(--ml-color-accent-gold)'
                  : 'var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
                boxShadow: selected ? '0 0 0 1px var(--ml-color-accent-gold)' : 'none',
              }}
            >
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                }}
              >
                {PHIL_AUTONOMY_LABELS[option]}
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  lineHeight: 1.45,
                }}
              >
                {PHIL_AUTONOMY_DESCRIPTIONS[option]}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
