import React from 'react';
import type { LucideIcon } from 'lucide-react';

import { radius, typography } from '@styles/tokens';
import { MEMORY_ACTION_STYLES, type MemoryActionTone } from '../knowledgeHubTokens';

export type MemoryActionButtonProps = {
  label: string;
  onClick: () => void;
  /** Semantic tone: primary (accent), success (confirm), danger (remove), neutral (secondary). */
  tone?: MemoryActionTone;
  icon?: LucideIcon;
  title?: string;
};

export function MemoryActionButton({
  label,
  onClick,
  tone = 'neutral',
  icon: Icon,
  title,
}: MemoryActionButtonProps) {
  const style = MEMORY_ACTION_STYLES[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        borderRadius: radius.pill,
        border: style.border,
        background: style.background,
        color: style.color,
        fontFamily: typography.family,
        fontSize: typography.xs,
        fontWeight: typography.bold,
        padding: '0.35rem 0.7rem',
        cursor: 'pointer',
      }}
    >
      {Icon ? <Icon size={12} /> : null}
      {label}
    </button>
  );
}
