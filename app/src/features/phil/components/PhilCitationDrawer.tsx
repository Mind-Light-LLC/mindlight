/** Slide-over drawer showing the verified record behind a [kind:id] citation. */
import React from 'react';
import { Modal } from '@components/ui/Modal';

export interface PhilCitationField {
  label: string;
  value: string;
}

export interface PhilCitationDrawerProps {
  open: boolean;
  /** Citation token such as `donor:123`. */
  citation: string;
  tableName: string;
  syncedAtIso?: string;
  fields: ReadonlyArray<PhilCitationField>;
  recordHref?: string;
  onClose: () => void;
}

const INK = 'var(--scene-ink, var(--ml-color-text-primary))';
const MUTED = 'var(--scene-ink-muted, var(--ml-color-text-muted))';
const BORDER = 'var(--scene-border, var(--ml-color-border-subtle))';

const PANEL: React.CSSProperties = {
  width: '100%',
  background: 'var(--scene-surface-card, var(--ml-elev-3))',
  color: INK,
  padding: '1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.7rem',
};

export function parseCitation(token: string): { kind: string; id: string } {
  const clean = token.replace(/^\[|\]$/g, '');
  const idx = clean.indexOf(':');
  return idx < 0
    ? { kind: clean, id: '' }
    : { kind: clean.slice(0, idx), id: clean.slice(idx + 1) };
}

function formatSynced(iso?: string): string {
  if (!iso) return 'Sync time unavailable';
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 'Sync time unavailable' : `Last synced ${new Date(ms).toUTCString()}`;
}

export const PhilCitationDrawer: React.FC<PhilCitationDrawerProps> = (props) => {
  const { open, citation, tableName, syncedAtIso, fields, recordHref, onClose } = props;
  if (!open) return null;
  const { id } = parseCitation(citation);
  return (
    <Modal isOpen onClose={onClose} size="sm" aria-label="Source record">
      <aside style={PANEL} data-testid="phil-citation-drawer">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1rem' }}>{tableName}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{ background: 'transparent', color: INK, border: 'none', cursor: 'pointer' }}
          >
            Close
          </button>
        </div>
        {id && <div style={{ fontSize: '0.75rem', color: MUTED }}>Record {id}</div>}
        <div data-testid="phil-citation-synced" style={{ fontSize: '0.75rem', color: MUTED }}>
          {formatSynced(syncedAtIso)}
        </div>
        <dl style={{ margin: 0 }}>
          {fields.map((f) => (
            <div
              key={f.label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '0.6rem',
                padding: '0.3rem 0',
                borderBottom: `1px solid ${BORDER}`,
                fontSize: '0.82rem',
              }}
            >
              <dt style={{ color: MUTED }}>{f.label}</dt>
              <dd style={{ margin: 0 }}>{f.value}</dd>
            </div>
          ))}
        </dl>
        {recordHref && (
          <a href={recordHref} style={{ color: INK, fontWeight: 600 }}>
            Open in workspace
          </a>
        )}
      </aside>
    </Modal>
  );
};
