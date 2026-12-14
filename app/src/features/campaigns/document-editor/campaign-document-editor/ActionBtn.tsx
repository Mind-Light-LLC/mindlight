import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface ActionBtnProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  color?: string;
  highlight?: boolean;
}

const ActionBtn = ({ icon: Icon, label, onClick, color, highlight }: ActionBtnProps) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.25rem',
      padding: '0.35rem 0.65rem',
      borderRadius: '7px',
      ...(highlight ? accentGlass('#2563EB') : neutralGlass()),
      border: 'none',
      fontSize: '0.7rem',
      fontWeight: '700',
      color: highlight
        ? 'var(--ml-color-text-primary, #000)'
        : color || 'var(--ml-color-text-muted, #666)',
      cursor: 'pointer',
      flexShrink: 0,
    }}
  >
    <Icon size={12} /> {label}
  </button>
);

export default ActionBtn;
