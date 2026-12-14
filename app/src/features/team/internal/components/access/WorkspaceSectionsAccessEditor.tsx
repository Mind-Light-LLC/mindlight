import React from 'react';
import { Loader2 } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import type { AssignableDashboardTabMeta } from '@lib/workspaceDashboardAllowlist';

export interface WorkspaceSectionsAccessEditorProps {
  assignable: AssignableDashboardTabMeta[];
  mode: 'full' | 'custom';
  setMode: (m: 'full' | 'custom') => void;
  picked: Set<string>;
  toggleTab: (id: string) => void;
  saving: boolean;
  onSave: () => void;
  readOnly?: boolean;
}

export function WorkspaceSectionsAccessEditor({
  assignable,
  mode,
  setMode,
  picked,
  toggleTab,
  saving,
  onSave,
  readOnly = false,
}: WorkspaceSectionsAccessEditorProps) {
  const ro = readOnly;
  const labelMuted = {
    fontSize: '0.72rem',
    fontWeight: 700 as const,
    color: 'var(--ml-color-text-muted, var(--ml-color-text-muted))',
  };

  return (
    <>
      <div style={labelMuted}>Manager · dashboard sections</div>
      <div
        style={{
          display: 'flex',
          gap: '8px',
          opacity: ro ? 0.55 : 1,
          pointerEvents: ro ? 'none' : 'auto',
        }}
      >
        <button
          type="button"
          onClick={() => setMode('full')}
          disabled={ro}
          style={{
            flex: 1,
            padding: '8px 10px',
            borderRadius: '10px',
            border:
              mode === 'full'
                ? '2px solid var(--ml-color-accent-gold)'
                : '1px solid var(--ml-color-border-subtle)',
            background: mode === 'full' ? 'var(--ml-glass-surface-bg)' : '#fff',
            fontWeight: 700,
            fontSize: '0.78rem',
            cursor: 'pointer',
          }}
        >
          Full workspace
        </button>
        <button
          type="button"
          onClick={() => setMode('custom')}
          disabled={ro}
          style={{
            flex: 1,
            padding: '8px 10px',
            borderRadius: '10px',
            border:
              mode === 'custom'
                ? '2px solid var(--ml-color-accent-gold)'
                : '1px solid var(--ml-color-border-subtle)',
            background: mode === 'custom' ? 'var(--ml-glass-surface-bg)' : '#fff',
            fontWeight: 700,
            fontSize: '0.78rem',
            cursor: 'pointer',
          }}
        >
          Choose sections
        </button>
      </div>

      {mode === 'custom' ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            maxHeight: '220px',
            overflowY: 'auto',
          }}
        >
          {assignable.map((tab) => (
            <label
              key={tab.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              <Checkbox
                checked={picked.has(tab.id)}
                onChange={() => toggleTab(tab.id)}
                disabled={ro}
              />
              {tab.label}
            </label>
          ))}
        </div>
      ) : null}

      <button
        type="button"
        disabled={saving || ro}
        onClick={onSave}
        title={ro ? 'Sample roster — cannot save' : undefined}
        style={{
          padding: '11px 14px',
          borderRadius: '12px',
          border: 'none',
          background: ro
            ? 'var(--ml-color-border-subtle)'
            : 'linear-gradient(135deg,var(--ml-color-accent-gold),#B8860B)',
          color: ro ? 'var(--ml-color-text-muted)' : 'var(--ml-color-text-primary)',
          fontWeight: 800,
          fontSize: '0.85rem',
          cursor: saving ? 'wait' : ro ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        {saving ? <Loader2 size={18} style={{ animation: 'spin 0.9s linear infinite' }} /> : null}
        Save access
      </button>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );
}
