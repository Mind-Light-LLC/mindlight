import React from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';
import { radius } from '@styles/tokens';
import type { EmptyStateAction, EmptyStateSize, EmptyStateSurface } from '../EmptyState';
import { SurfaceState } from '../SurfaceState';

/**
 * Canonical Workspace Empty / State Well Stencil (`WorkspaceEmptyState`).
 *
 * Wraps `SurfaceState` inside the signature Mind Light dashed-border well
 * (`mindlight-ui` Chrome freeze: "Empty-state shape: dashed well, serif heading,
 * one solid accent CTA").
 *
 * Enforces DR-006 by construction: callers may pass `state="loading"`,
 * `state="error"`, `state="not-connected"`, or `state="empty"` (default) so a
 * failed fetch or un-wired integration never masquerades as "nothing here".
 *
 * Uses `--ml-color-*` tokens only. No raw hex literals, no `any`, no em dashes.
 */

export interface WorkspaceEmptyStateProps {
  /** Title shown when `state` is `'empty'` (or optional custom error heading). */
  readonly title: string;
  /** Supporting copy explaining what belongs here or how Phil helps. */
  readonly description?: React.ReactNode;
  /** Leading icon inside the well (defaults to `Inbox`). */
  readonly icon?: LucideIcon;
  /** Primary accent CTA inside the empty well. */
  readonly primaryAction?: EmptyStateAction;
  /** Optional secondary ghost CTA inside the empty well. */
  readonly secondaryAction?: EmptyStateAction;
  /** Workspace accent hex for the primary CTA. */
  readonly accent?: string;
  /** Surface mode (`light` follows scene tokens; `dark` for dark glass panels). */
  readonly surface?: EmptyStateSurface;
  /** Well padding preset. `card` fits a one-row grid card. `md` fits a pop-up or list pane. */
  readonly size?: EmptyStateSize;
  /**
   * Door when `state` is `not-connected`. Omitted opens Settings > Integrations.
   * `null` draws no door.
   */
  readonly connect?: EmptyStateAction | null;
  /**
   * DR-006 state discriminator. Defaults to `'empty'`.
   * Pass `'loading'`, `'error'`, or `'not-connected'` to render distinct states
   * inside the same well frame without layout jump.
   */
  readonly state?: 'empty' | 'loading' | 'error' | 'not-connected';
  /** Error message when `state === 'error'`. */
  readonly errorMessage?: React.ReactNode;
  /** Retry callback when `state === 'error'`. */
  readonly onRetry?: () => void;
  /** Unconnected source name when `state === 'not-connected'`. */
  readonly unconnectedSource?: string;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly 'data-testid'?: string;
}

const WELL_BORDER = 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))';
const WELL_BG = 'var(--ml-color-bg-surface, #f4f4f5)';

export const WorkspaceEmptyState: React.FC<WorkspaceEmptyStateProps> = ({
  title,
  description,
  icon = Inbox,
  primaryAction,
  secondaryAction,
  accent,
  surface = 'light',
  size = 'md',
  state = 'empty',
  errorMessage,
  onRetry,
  unconnectedSource = 'this data source',
  connect,
  className,
  style,
  'data-testid': testId = 'workspace-empty-state',
}) => {
  const compact = size === 'card';
  const wellStyle: React.CSSProperties = {
    border: `1.5px dashed ${WELL_BORDER}`,
    borderRadius: compact ? radius.xl : radius['2xl'],
    background: WELL_BG,
    padding: compact ? '0.45rem 0.6rem' : '1.25rem',
    boxSizing: 'border-box',
    minHeight: 0,
    height: compact ? '100%' : undefined,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    ...style,
  };

  if (state === 'loading') {
    return (
      <div className={className} style={wellStyle} data-testid={testId}>
        <SurfaceState state="loading" shape="rows" lines={3} label={`Loading ${title}`} />
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className={className} style={wellStyle} data-testid={testId}>
        <SurfaceState
          state="error"
          title={title}
          message={errorMessage ?? description ?? 'Could not load this section right now.'}
          retry={onRetry}
        />
      </div>
    );
  }

  if (state === 'not-connected') {
    return (
      <div className={className} style={wellStyle} data-testid={testId}>
        <SurfaceState
          state="not-connected"
          source={unconnectedSource}
          description={description}
          icon={icon}
          surface={surface}
          accent={accent}
          size={size}
          connect={connect}
        />
      </div>
    );
  }

  return (
    <div className={className} style={wellStyle} data-testid={testId}>
      <SurfaceState
        state="empty"
        icon={icon}
        title={title}
        description={description}
        action={primaryAction}
        secondaryAction={secondaryAction}
        surface={surface}
        accent={accent}
        size={size}
      />
    </div>
  );
};
