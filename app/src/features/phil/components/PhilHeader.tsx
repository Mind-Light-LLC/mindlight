import React from 'react';
import { usePhilMainColumnMaxPx } from '@contexts/DashboardChromePrefsContext';
import type { PhilAccountSensor } from '../philWorkspaceShellTypes';

/** Narrow the loosely-typed `nonprofit` prop to a display name, or null. */
function organizationName(nonprofit: unknown): string | null {
  if (!nonprofit || typeof nonprofit !== 'object') return null;
  const name = (nonprofit as { name?: unknown }).name;
  return typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;
}

export const PhilHeader = ({
  nonprofit,
  sensor: _sensor,
  onOpenWorkspaceToolsMenu: _onOpenWorkspaceToolsMenu,
  onUndoLastTurn: _onUndoLastTurn,
  canUndoLastTurn: _canUndoLastTurn = false,
  readOnlyBanner = null,
}: {
  /**
   * The organization Phil is operating on. The header shows only the
   * organization name on the top left; the right-side utility icons (home,
   * 4-box grid, undo, column width) are intentionally omitted.
   */
  nonprofit?: unknown;
  /** Retained for shell prop compatibility. */
  sensor?: PhilAccountSensor;
  onOpenWorkspaceToolsMenu?: () => void;
  onUndoLastTurn?: () => void;
  canUndoLastTurn?: boolean;
  readOnlyBanner?: string | null;
}) => {
  const philMainColumnMaxPx = usePhilMainColumnMaxPx();
  const orgName = organizationName(nonprofit);

  return (
    <header
      style={{
        minHeight: '60px',
        padding: '0 28px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        borderBottom: '1px solid var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          minHeight: '60px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.65rem',
          minWidth: 0,
        }}
      >
        {orgName ? (
          <span
            data-testid="phil-header-scope"
            title={`Phil is working on ${orgName}`}
            style={{
              margin: 0,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: "'Fraunces', Georgia, serif",
              fontSize: '19px',
              fontWeight: 600,
              letterSpacing: '-0.01em',
              color: 'var(--ml-color-text-primary, #1A1A17)',
            }}
          >
            {orgName}
          </span>
        ) : null}
      </div>

      {readOnlyBanner ? (
        <div
          style={{
            maxWidth: philMainColumnMaxPx,
            width: '100%',
            margin: '0 auto 0.65rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '10px',
            background: 'rgba(37, 99, 235, 0.08)',
            border: '1px solid rgba(37, 99, 235, 0.2)',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-primary, #1E40AF)',
            lineHeight: 1.45,
          }}
        >
          {readOnlyBanner}
        </div>
      ) : null}
    </header>
  );
};
