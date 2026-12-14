import React, { useState } from 'react';
import type { DeveloperApiKey } from '@api';
import {
  DEV_THEME,
  buttonStyle,
  cellStyle,
  headCellStyle,
  mutedText,
  pillStyle,
} from './developersStyles';
import { formatDateTime, scopeLabel } from './developersFormat';

type SecretRevealProps = {
  secret: string;
  title: string;
  detail?: string;
  onDismiss: () => void;
};

/** A freshly minted secret, shown once. Dismissing it removes it from memory. */
export function SecretReveal({ secret, title, detail, onDismiss }: SecretRevealProps) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };
  return (
    <div
      role="region"
      aria-label="New API key"
      style={{
        padding: '0.8rem 0.9rem',
        borderRadius: 12,
        border: `1px solid ${DEV_THEME.borderStrong}`,
        background: DEV_THEME.surface,
        display: 'grid',
        gap: '0.5rem',
      }}
    >
      <strong style={{ fontSize: '0.8rem', color: DEV_THEME.ink }}>{title}</strong>
      <p style={mutedText}>
        Copy it now. You will not see this key again. Store it in a secret manager, never in code.
      </p>
      {detail ? <p style={mutedText}>{detail}</p> : null}
      <code
        data-testid="developer-api-secret"
        style={{
          display: 'block',
          padding: '0.5rem 0.6rem',
          borderRadius: 8,
          background: DEV_THEME.card,
          border: `1px solid ${DEV_THEME.border}`,
          fontSize: '0.76rem',
          overflowWrap: 'anywhere',
        }}
      >
        {secret}
      </code>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <button type="button" style={buttonStyle} onClick={() => void copySecret()}>
          {copy === 'copied' ? 'Copied' : 'Copy key'}
        </button>
        <button type="button" style={buttonStyle} onClick={onDismiss}>
          I saved it
        </button>
        {copy === 'failed' && (
          <span role="alert" style={{ fontSize: '0.72rem', color: DEV_THEME.danger }}>
            Copy failed. Select the key and copy it by hand.
          </span>
        )}
      </div>
    </div>
  );
}

type KeyTableProps = {
  keys: DeveloperApiKey[];
  canManage: boolean;
  busy: boolean;
  onRotate: (key: DeveloperApiKey) => void;
  onRevoke: (key: DeveloperApiKey) => void;
};

export function KeyTable({ keys, canManage, busy, onRotate, onRevoke }: KeyTableProps) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={headCellStyle}>Name</th>
            <th style={headCellStyle}>Prefix</th>
            <th style={headCellStyle}>Access</th>
            <th style={headCellStyle}>Created by</th>
            <th style={headCellStyle}>Last used</th>
            <th style={headCellStyle}>State</th>
            {canManage && <th style={headCellStyle}>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => {
            const label = key.name || 'Unnamed key';
            const revoked = key.revokedAt !== null;
            return (
              <tr key={key.id} style={{ opacity: revoked ? 0.6 : 1 }}>
                <td style={{ ...cellStyle, fontWeight: 700 }}>{label}</td>
                <td style={cellStyle}>
                  <code>{key.keyPrefix}…</code>
                </td>
                <td style={cellStyle}>{scopeLabel(key.scopes)}</td>
                <td style={cellStyle}>{key.createdByName || 'Unknown'}</td>
                <td style={cellStyle}>{formatDateTime(key.lastUsedAt)}</td>
                <td style={cellStyle}>
                  <span style={pillStyle(revoked ? 'neutral' : 'ok')}>
                    {revoked ? `Revoked ${formatDateTime(key.revokedAt)}` : 'Active'}
                  </span>
                </td>
                {canManage && (
                  <td style={{ ...cellStyle, whiteSpace: 'nowrap' }}>
                    {!revoked && (
                      <span style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Rotate ${label}`}
                          style={buttonStyle}
                          onClick={() => onRotate(key)}
                        >
                          Rotate
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Revoke ${label}`}
                          style={{ ...buttonStyle, color: DEV_THEME.danger }}
                          onClick={() => onRevoke(key)}
                        >
                          Revoke
                        </button>
                      </span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
