import React from 'react';
import { Upload } from 'lucide-react';
import type { ConnectorSpec } from '@config/integrations/catalog';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

/**
 * The answer for everything the catalog does not list, and the action behind
 * every `import` connector.
 *
 * It hands off to Phil rather than opening a file picker here. That is the
 * honest routing: the workspace already reads an uploaded file end to end
 * (upload -> `file-ingest` text extraction -> `classifyUpload` filing -> Phil's
 * corpus), and Phil is where the person can say what the file IS and see what
 * was matched before anything is saved. A bare file input on this tab would
 * drop the file into storage with no mapping conversation, which is the part
 * that actually keeps data from being lost in translation.
 *
 * `open-phil` is consumed by `DashboardFrame` and `usePhilOpenPhilHandoffBridge`,
 * both mounted above this tab, so the handoff works whether or not this panel
 * stays on screen.
 */
export function openBringAnything(spec?: ConnectorSpec) {
  const prompt = spec
    ? `I want to bring our ${spec.name} data into Mind Light. ${spec.add} Can you walk me through it and show me what you matched before saving anything?`
    : 'I want to bring some of our data into Mind Light. I have an export I can share. Can you tell me what to send and show me what you matched before saving anything?';

  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt,
        modeKey: 'phil',
        sourceContext: spec ? `integrations:${spec.key}` : 'integrations:bring-anything',
      },
    }),
  );
}

export interface BringAnythingProps {
  onOpenBridge?: () => void;
}

export const BringAnything = ({ onOpenBridge }: BringAnythingProps = {}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '1rem',
      flexWrap: 'wrap',
      padding: '1.1rem 1.2rem',
      borderRadius: '14px',
      border: '1.5px dashed var(--ml-color-border-subtle, rgba(128,128,128,0.3))',
      background: FINANCIAL_NEUTRAL_SURFACE.background,
    }}
  >
    <div
      aria-hidden="true"
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--ml-color-success, #22c55e)',
        background: 'color-mix(in srgb, var(--ml-color-success, #22c55e) 12%, transparent)',
      }}
    >
      <Upload size={18} />
    </div>

    <div style={{ flex: 1, minWidth: '16rem' }}>
      <div
        style={{
          fontSize: '0.9rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          marginBottom: '0.15rem',
        }}
      >
        Do not see yours? Bring it anyway.
      </div>
      <p
        style={{
          margin: 0,
          fontSize: '0.76rem',
          lineHeight: 1.5,
          color: 'var(--ml-color-text-muted, #8a8a8a)',
        }}
      >
        An export, a spreadsheet, a PDF board report, or a custom API tool. Map it to the Nonprofit
        Canonical Model or let Phil walk you through it before anything is saved.
      </p>
    </div>

    <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0, flexWrap: 'wrap' }}>
      {onOpenBridge && (
        <button
          type="button"
          onClick={onOpenBridge}
          style={{
            padding: '0.55rem 0.95rem',
            borderRadius: 10,
            border: '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.3))',
            cursor: 'pointer',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            background: 'transparent',
          }}
        >
          Map tool or export
        </button>
      )}
      <button
        type="button"
        onClick={() => openBringAnything()}
        style={{
          padding: '0.55rem 0.95rem',
          borderRadius: 10,
          border: 'none',
          cursor: 'pointer',
          fontSize: '0.78rem',
          fontWeight: 700,
          color: '#fff',
          background: 'var(--ml-color-success, #22c55e)',
        }}
      >
        Bring your data
      </button>
    </div>
  </div>
);
