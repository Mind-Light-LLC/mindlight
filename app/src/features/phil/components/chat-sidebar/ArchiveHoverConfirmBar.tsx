import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import React, { useState } from 'react';
import Checkbox from '@components/ui/Checkbox';

export interface ArchiveHoverConfirmBarProps {
  onCancel: () => void;
  onConfirm: (opts: { dontAskAgain: boolean }) => void;
}

/**
 * Inline confirmation shown under the hover-card archive control (replaces window.confirm).
 */
export function ArchiveHoverConfirmBar({ onCancel, onConfirm }: ArchiveHoverConfirmBarProps) {
  const [dontAskAgain, setDontAskAgain] = useState(false);

  return (
    <div
      style={{
        marginTop: '0.5rem',
        padding: '0.45rem 0.5rem',
        borderRadius: '8px',
        border: '1px solid rgba(212, 175, 55, 0.28)',
        background: String(neutralGlass().background),
        display: 'grid',
        gap: '0.4rem',
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: '0.66rem',
          lineHeight: 1.45,
          color: 'var(--ml-color-text-muted, #4b5563)',
        }}
      >
        Archive this chat? It will be removed from the sidebar.
      </p>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.62rem',
          color: 'var(--ml-color-text-primary, #6b7280)',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        <Checkbox
          checked={dontAskAgain}
          onChange={() => setDontAskAgain((v) => !v)}
          size={12}
          color="var(--ml-color-text-primary, #8B6C2F)"
        />
        Don&apos;t ask again
      </label>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.3rem' }}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCancel();
          }}
          style={{
            borderRadius: '6px',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            background: String(neutralGlass().background),
            color: 'var(--ml-color-text-primary, #374151)',
            fontSize: '0.64rem',
            fontWeight: 700,
            padding: '0.28rem 0.5rem',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onConfirm({ dontAskAgain });
          }}
          style={{
            borderRadius: '6px',
            border: 'none',
            background: String(accentGlass(brand.gold).background),
            color: '#fff',
            fontSize: '0.64rem',
            fontWeight: 700,
            padding: '0.28rem 0.5rem',
            cursor: 'pointer',
          }}
        >
          Archive
        </button>
      </div>
    </div>
  );
}
