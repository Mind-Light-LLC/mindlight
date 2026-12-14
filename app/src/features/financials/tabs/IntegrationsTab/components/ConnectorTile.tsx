import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { ConnectorSpec } from '@config/integrations/catalog';
import { ConnectorMark } from '@components/ui/ConnectorMark';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

/**
 * One connector, as a calm row.
 *
 * The status language changed here on purpose. This tile used to render a red
 * `DISCONNECTED` badge on every connector the org had not set up, so a fresh
 * workspace showed eleven red alarms and read as broken. Not-connected is the
 * DEFAULT state of an integrations page, not a fault, and colouring it as a
 * fault spends the user's alarm response on nothing and leaves no louder signal
 * for a connector that has genuinely broken.
 *
 * So: absence is now expressed by the action ("Connect" / "Bring export"), and
 * colour is reserved for states that are actually true. Amber `BETA` means the
 * adapter exists but its OAuth app is not
 * registered, so the consent hop will fail with the provider's own error.
 */
export interface ConnectorTileProps {
  spec: ConnectorSpec;
  connected: boolean;
  isSyncing: boolean;
  isOpen: boolean;
  /** Sync connectors expand in place; import connectors hand off to Phil. */
  onToggle: () => void;
  onBring: (spec: ConnectorSpec) => void;
  children?: React.ReactNode;
}

export const ConnectorTile = ({
  spec,
  connected,
  isSyncing,
  isOpen,
  onToggle,
  onBring,
  children,
}: ConnectorTileProps) => {
  const isSync = spec.connect === 'sync';
  const expandInline = isSync || (spec.connect === 'import' && spec.key === 'keela');
  const activate = () => (expandInline ? onToggle() : onBring(spec));

  return (
    <div
      id={`integration-${spec.key}`}
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: connected
          ? '1px solid color-mix(in srgb, var(--ml-color-success, #22c55e) 34%, transparent)'
          : '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.2))',
        borderRadius: '14px',
        overflow: 'hidden',
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isSync ? isOpen : undefined}
        onClick={activate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.7rem',
          padding: '0.7rem 0.8rem',
          cursor: 'pointer',
        }}
      >
        <ConnectorMark spec={spec} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {spec.name}
            </span>
            {isSyncing && (
              <span
                aria-label="Syncing"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  flexShrink: 0,
                  background: 'var(--ml-color-success, #22c55e)',
                }}
              />
            )}
            {spec.status === 'beta' && (
              <span
                style={{
                  flexShrink: 0,
                  fontSize: '0.55rem',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  padding: '0 0.25rem',
                  borderRadius: 4,
                  color: 'var(--ml-color-warning, #b7791f)',
                  border: '1px solid currentColor',
                }}
              >
                BETA
              </span>
            )}
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #8a8a8a)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {spec.syncs}
          </div>
        </div>

        {connected || isSyncing ? (
          <span
            style={{
              flexShrink: 0,
              fontSize: '0.7rem',
              fontWeight: 700,
              color: 'var(--ml-color-success, #22c55e)',
            }}
          >
            {isSyncing ? 'Syncing' : 'Connected'}
          </span>
        ) : (
          <span
            style={{
              flexShrink: 0,
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '0.32rem 0.6rem',
              borderRadius: 8,
              ...(isSync
                ? {
                    color: 'var(--ml-color-success, #22c55e)',
                    background:
                      'color-mix(in srgb, var(--ml-color-success, #22c55e) 12%, transparent)',
                    border:
                      '1px solid color-mix(in srgb, var(--ml-color-success, #22c55e) 30%, transparent)',
                  }
                : {
                    color: 'var(--ml-color-text-muted, #8a8a8a)',
                    border: '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.25))',
                  }),
            }}
          >
            {isSync ? 'Connect' : 'Bring export'}
          </span>
        )}

        {expandInline && (
          <ChevronDown
            size={14}
            aria-hidden="true"
            style={{
              flexShrink: 0,
              color: 'var(--ml-color-text-muted, #8a8a8a)',
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 200ms ease',
            }}
          />
        )}
      </div>

      {expandInline && isOpen && children}
    </div>
  );
};
