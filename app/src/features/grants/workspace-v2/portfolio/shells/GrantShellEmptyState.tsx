import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, grantsGlass } from '../../grantWorkspaceTokens';

/**
 * Shared honest empty-state for the net-new grant surfaces (Wave A reshell).
 *
 * These surfaces have no data yet: their real functionality lands in later waves.
 * This primitive names the surface and states, in one plain sentence, what will
 * live there. It fabricates no counts, rows, dates, or testimonials, per the
 * honest-framing posture.
 */

export interface GrantShellEmptyStateProps {
  /** Optional lucide icon; purely decorative, aria-hidden. */
  icon?: LucideIcon;
  /** Surface name, rendered as the heading. */
  title: string;
  /** One plain sentence naming what will live here in a later wave. */
  description: string;
  'data-testid'?: string;
}

const GrantShellEmptyState: React.FC<GrantShellEmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  'data-testid': testId = 'grant-shell-empty-state',
}) => {
  return (
    <div
      data-testid={testId}
      style={{
        ...grantsGlass('surface'),
        borderRadius: '0.85rem',
        padding: '2.25rem 1.5rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.6rem',
        textAlign: 'center',
        fontFamily: T.font,
      }}
    >
      {Icon ? (
        <span
          aria-hidden
          style={{
            display: 'grid',
            placeItems: 'center',
            width: '2.5rem',
            height: '2.5rem',
            borderRadius: '0.7rem',
            background: T.goldSoft,
            color: T.gold,
          }}
        >
          <Icon size={20} aria-hidden />
        </span>
      ) : null}
      <h3
        style={{
          margin: 0,
          fontFamily: T.serif,
          fontSize: '1.05rem',
          letterSpacing: '-0.015em',
          fontWeight: 600,
          color: T.ink,
        }}
      >
        {title}
      </h3>
      <p style={{ margin: 0, maxWidth: '46ch', color: T.muted, fontSize: '0.86rem' }}>
        {description}
      </p>
    </div>
  );
};

export default GrantShellEmptyState;
