/**
 * One clickable entity in a Body of Knowledge roster. A person, program, grant,
 * or note: title, a line of context, and how many memories ride on it.
 */
import React from 'react';
import { radius, typography } from '@styles/tokens';
import { HUB_TOKENS, getHubDomainTone, hubPanelStyle } from '../knowledgeHubTokens';
import type { BokEntity } from './bokEntityTypes';

export interface BokEntityCardProps {
  entity: BokEntity;
  selected: boolean;
  onSelect: (id: string) => void;
}

function initials(title: string): string {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

export function BokEntityCard({ entity, selected, onSelect }: BokEntityCardProps) {
  const memoryCount = entity.memoryIds.length;
  const memoryLabel =
    memoryCount === 1 ? '1 memory' : memoryCount > 1 ? `${memoryCount} memories` : null;
  const tone = getHubDomainTone(entity.kind);

  return (
    <button
      type="button"
      onClick={() => onSelect(entity.id)}
      aria-pressed={selected}
      aria-label={
        memoryLabel
          ? `${entity.title}, ${entity.subtitle || entity.kind}, ${memoryLabel}`
          : entity.title
      }
      style={{
        ...hubPanelStyle,
        gap: '0.45rem',
        padding: '0.85rem 0.95rem',
        textAlign: 'left',
        cursor: 'pointer',
        width: '100%',
        fontFamily: typography.family,
        borderTop: selected ? `1.5px solid ${tone.accent}` : `1px solid ${HUB_TOKENS.borderSubtle}`,
        borderRight: selected
          ? `1.5px solid ${tone.accent}`
          : `1px solid ${HUB_TOKENS.borderSubtle}`,
        borderBottom: selected
          ? `1.5px solid ${tone.accent}`
          : `1px solid ${HUB_TOKENS.borderSubtle}`,
        borderLeft: `3px solid ${tone.accent}`,
        background: selected ? tone.bg : HUB_TOKENS.card,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
        {entity.imageUrl ? (
          <img
            src={entity.imageUrl}
            alt=""
            aria-hidden
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              objectFit: 'cover',
              flexShrink: 0,
            }}
          />
        ) : (
          <span
            aria-hidden
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: tone.bg,
              border: `1px solid ${tone.border}`,
              color: tone.color,
              fontSize: typography.sm,
              fontWeight: typography.bold,
            }}
          >
            {initials(entity.title)}
          </span>
        )}
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
          <span
            style={{
              fontSize: typography.base,
              fontWeight: typography.bold,
              color: HUB_TOKENS.ink,
              lineHeight: 1.25,
            }}
          >
            {entity.title}
          </span>
          {entity.subtitle ? (
            <span style={{ fontSize: typography.sm, color: HUB_TOKENS.muted, lineHeight: 1.35 }}>
              {entity.subtitle}
            </span>
          ) : null}
        </span>
      </span>
      {memoryLabel ? (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            alignSelf: 'flex-start',
            padding: '0.12rem 0.55rem',
            borderRadius: radius.pill,
            background: tone.bg,
            border: `1px solid ${tone.border}`,
            color: tone.color,
            fontSize: typography.xs,
            fontWeight: typography.bold,
          }}
        >
          {memoryLabel}
        </span>
      ) : null}
    </button>
  );
}
