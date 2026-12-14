import React from 'react';
import { Focus } from 'lucide-react';
import type { PhilCanvasEntity } from '../types';

export const PhilComposerContextBar = ({ entities }: { entities: PhilCanvasEntity[] }) => {
  if (!entities.length) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        flexWrap: 'wrap',
        marginBottom: '0.55rem',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.72rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-primary, #8B6C2F)',
        }}
      >
        <Focus size={13} />
        Active context
      </span>
      {entities.map((entity) => (
        <span
          key={`${entity.kind}:${entity.id}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0.35rem 0.6rem',
            borderRadius: '999px',
            background: 'var(--ml-color-accent-gold-soft, rgba(139, 108, 47, 0.08))',
            color: 'var(--ml-color-text-primary, #8B6C2F)',
            fontSize: '0.72rem',
            fontWeight: 700,
          }}
        >
          {entity.kind}: {entity.title}
        </span>
      ))}
    </div>
  );
};
