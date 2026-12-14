import React from 'react';
import { AlertCircle, XCircle } from 'lucide-react';

/* ──────────────────────────────────────────────────────────────
 *  Connection Status Badge
 * ────────────────────────────────────────────────────────────── */
interface StatusBadgeProps {
  connected: boolean;
  compact?: boolean;
}

export const StatusBadge = ({ connected, compact = false }: StatusBadgeProps) => {
  if (!connected) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          padding: compact ? '0.18rem 0.5rem' : '0.35rem 0.65rem',
          borderRadius: '6px',
          background: 'color-mix(in srgb, var(--ml-color-danger) 12%, transparent)',
          border: '1px solid var(--ml-color-danger, #ef444420)',
        }}
      >
        <XCircle size={compact ? 11 : 12} color="var(--ml-color-danger, #ef4444)" />
        <span
          style={{
            fontSize: compact ? '0.55rem' : '0.65rem',
            fontWeight: '700',
            color: 'var(--ml-color-danger, #ef4444)',
          }}
        >
          DISCONNECTED
        </span>
      </div>
    );
  }
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: compact ? '0.18rem 0.5rem' : '0.35rem 0.65rem',
        borderRadius: '6px',
        background: 'color-mix(in srgb, var(--ml-color-warning) 12%, transparent)',
        border: '1px solid var(--ml-color-warning, #f59e0b20)',
      }}
    >
      <AlertCircle size={compact ? 11 : 12} color="var(--ml-color-warning, #f59e0b)" />
      <span
        style={{
          fontSize: compact ? '0.55rem' : '0.65rem',
          fontWeight: '700',
          color: 'var(--ml-color-warning, #f59e0b)',
        }}
      >
        CONNECTED
      </span>
    </div>
  );
};
