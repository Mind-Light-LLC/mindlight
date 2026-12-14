import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { colors } from '@styles/tokens';
import { hexToRgba } from '../../utils/hexToRgba';

/**
 * Round 32px chat-panel control button (memory, files, new conversation,
 * collapse). Hover chrome follows the hosting window's accent; defaults to the
 * brand gold the Home dock shipped with.
 */
export function ChatControlButton({
  title,
  onClick,
  children,
  accentHex = 'var(--ml-color-accent-gold, #8B6C2F)',
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  /** Hover border/icon color; the hosting window's nav accent. */
  accentHex?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        background: String(neutralGlass().background),
        border: '1px solid rgba(15, 23, 42, 0.08)',
        color: colors.textMuted,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.15s ease',
        padding: 0,
        outline: 'none',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = hexToRgba(accentHex, 0.45);
        e.currentTarget.style.color = accentHex;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'rgba(15, 23, 42, 0.08)';
        e.currentTarget.style.color = colors.textMuted;
      }}
    >
      {children}
    </button>
  );
}
