import React from 'react';
import { AlertTriangle, Inbox, Link2, RefreshCw, type LucideIcon } from 'lucide-react';

import { dispatchDashboardSettingsNavigation } from '@lib/dashboardNavigation';

import {
  EmptyState,
  type EmptyStateAction,
  type EmptyStateSize,
  type EmptyStateSurface,
} from './EmptyState';
import { SkeletonRow } from './glass/GlassSkeletons';
import skeletonStyles from './glass/glassSkeleton.module.css';

/**
 * The five states a data-backed surface can be in, drawn once.
 *
 * Lifted out of the retired view-descriptor leaf renderer, which implemented
 * them for descriptor-drawn workspaces and nowhere else. Every hand-written
 * workspace body was left to reinvent them, and 97 files did, most of them
 * as a bare `Loader2` spinner with no empty, error or not-connected branch at
 * all (counted by the `ad-hoc-loading` rule in `design_gate.mjs`).
 *
 * The states, and why each one is its own thing rather than a flag on another:
 *
 *   loading        A skeleton, never a spinner and never an empty state. Shape
 *                  follows the content it stands in for so the frame does not
 *                  jump when the rows arrive.
 *   empty          The source is wired and answered "nothing". The one state
 *                  allowed to say the organisation has no X yet.
 *   not-connected  The source is NOT wired, so nothing was read. Names the
 *                  source and offers the door to connect it. Its copy never
 *                  claims the organisation has nothing, because nobody looked.
 *                  Collapsing this into `empty` is how a wiring bug tells a
 *                  director they have no donors.
 *   error          The read was attempted and failed. `role="alert"`, the
 *                  message, and a retry when the caller can offer one. The
 *                  states rule in the design gate exists to force this branch.
 *   stale          The data is real but old: renders the children as they are
 *                  under a quiet "as of <time>" marker and an optional refresh.
 *                  The ONLY state that renders children, by type.
 *
 * Tokens only. Ink and grounds read from the theme contract so the primitive
 * follows the scene, and every action fills with `--ml-workspace-accent`,
 * which the dashboard frame publishes for the active tab.
 */

export type SurfaceLoadingShape = 'lines' | 'rows' | 'body';

interface SurfaceStateCommon {
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
  /** Forwarded to EmptyState for the two states that delegate to it. */
  surface?: EmptyStateSurface;
  /** Hex workspace accent for the EmptyState CTA. See `EmptyStateProps.accent`. */
  accent?: string;
  /**
   * `card` is the compact well that fits a one-row grid card. `md` is the
   * panel and pop-up size. Loading, error, and stale ignore it.
   */
  size?: EmptyStateSize;
}

export interface SurfaceLoadingProps extends SurfaceStateCommon {
  state: 'loading';
  /** `lines` for text, `rows` for a list, `body` for a whole workspace body. */
  shape?: SurfaceLoadingShape;
  /** Line count for `lines`; row count for `rows` and `body`. */
  lines?: number;
  /** The accessible announcement. Say what is loading when you know. */
  label?: string;
}

export interface SurfaceEmptyProps extends SurfaceStateCommon {
  state: 'empty';
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
}

export interface SurfaceNotConnectedProps extends SurfaceStateCommon {
  state: 'not-connected';
  /** The source that is not wired, in the reader's words: "your bank", "donations". */
  source: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /**
   * The door. Omitted opens Settings > Integrations, the one destination every
   * connect affordance shares (see `ConnectSourceCTA`). Pass `null` when the
   * gap is not the reader's to close, e.g. a descriptor naming a source the
   * host never registered, which is a wiring bug and not a missing integration.
   */
  connect?: EmptyStateAction | null;
}

export interface SurfaceErrorProps extends SurfaceStateCommon {
  state: 'error';
  title?: string;
  message: React.ReactNode;
  retry?: () => void;
  retryLabel?: string;
}

export interface SurfaceStaleProps extends SurfaceStateCommon {
  state: 'stale';
  /** When the data shown was last true. */
  asOf: Date | string | number;
  children: React.ReactNode;
  refresh?: () => void;
  refreshLabel?: string;
}

export type SurfaceStateProps =
  | SurfaceLoadingProps
  | SurfaceEmptyProps
  | SurfaceNotConnectedProps
  | SurfaceErrorProps
  | SurfaceStaleProps;

// ── Shared styling ───────────────────────────────────────────────────────────

const ACCENT_FILL = 'var(--ml-workspace-accent, var(--ml-color-accent-gold, #b4881b))';
const ACCENT_INK = 'var(--ml-workspace-accent-ink, var(--ml-color-accent-gold-ink, #1a1a1a))';
const MUTED_INK = 'var(--ml-color-text-muted, #55635d)';

const accentButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.45rem 0.95rem',
  borderRadius: '999px',
  border: 'none',
  fontSize: '0.8rem',
  fontWeight: 700,
  letterSpacing: '0.02em',
  cursor: 'pointer',
  background: ACCENT_FILL,
  color: ACCENT_INK,
};

const quietButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: 0,
  border: 'none',
  background: 'transparent',
  fontSize: 'inherit',
  fontWeight: 600,
  cursor: 'pointer',
  color: ACCENT_FILL,
};

/** One shimmer bone, from the glass kit's stylesheet so reduced-motion is honoured. */
function Bone({ width, height, radius }: { width: string; height: string; radius?: string }) {
  return (
    <span
      aria-hidden
      className={skeletonStyles.block}
      style={{ display: 'block', width, height, borderRadius: radius }}
    />
  );
}

// ── The states ───────────────────────────────────────────────────────────────

function Loading({ shape = 'lines', lines, label = 'Loading' }: SurfaceLoadingProps) {
  const count = Math.max(1, lines ?? 3);
  if (shape === 'lines') {
    const widths = ['90%', '70%', '55%', '80%', '62%'];
    return (
      <div role="status" aria-busy="true" aria-label={label} className={skeletonStyles.stack}>
        {Array.from({ length: count }, (_, i) => (
          <Bone key={i} width={widths[i % widths.length]} height="0.75rem" />
        ))}
      </div>
    );
  }
  // `rows` has no wrapper, so the first row carries the announcement. `body`
  // wraps everything in one status region, so its rows stay generic and the
  // label is announced exactly once.
  const rows = Array.from({ length: count }, (_, i) => (
    <SkeletonRow key={i} aria-label={shape === 'rows' && i === 0 ? label : 'Loading'} />
  ));
  if (shape === 'rows') return <>{rows}</>;
  // A workspace body: heading, subtitle, a KPI strip, then the first rows.
  // Sized so the frame that replaces it lands roughly where this stood.
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}
    >
      <div className={skeletonStyles.stack}>
        <Bone width="38%" height="1.5rem" />
        <Bone width="58%" height="0.8rem" />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {[0, 1, 2].map((i) => (
          <Bone key={i} width="100%" height="4.5rem" radius="14px" />
        ))}
      </div>
      <div className={skeletonStyles.stack}>{rows}</div>
    </div>
  );
}

function Empty({ icon, title, description, action, secondaryAction, ...rest }: SurfaceEmptyProps) {
  return (
    <EmptyState
      icon={icon ?? Inbox}
      title={title}
      description={description}
      primaryAction={action}
      secondaryAction={secondaryAction}
      surface={rest.surface ?? 'light'}
      accent={rest.accent}
      size={rest.size}
    />
  );
}

function NotConnected({ source, description, icon, connect, ...rest }: SurfaceNotConnectedProps) {
  const label = `Connect ${source}`;
  const door: EmptyStateAction | undefined =
    connect === null
      ? undefined
      : (connect ?? {
          label,
          icon: Link2,
          onClick: () => dispatchDashboardSettingsNavigation('integrations', label),
        });
  return (
    <EmptyState
      icon={icon ?? Link2}
      variant="info"
      title="Not connected"
      description={
        description ??
        `Nothing is wired to ${source} yet, so this surface could not read it. That is a gap in the connection, not a record of nothing.`
      }
      primaryAction={door}
      surface={rest.surface ?? 'light'}
      accent={rest.accent}
      size={rest.size}
    />
  );
}

function ErrorSurface({ title, message, retry, retryLabel }: SurfaceErrorProps) {
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.75rem',
        padding: '1rem 1.1rem',
        borderRadius: '14px',
        border: '1px solid var(--ml-color-border-subtle, rgba(22,33,29,0.16))',
        background: 'var(--ml-glass-surface-bg, rgba(255,255,255,0.66))',
        color: 'var(--ml-color-text-primary, #16211d)',
      }}
    >
      <AlertTriangle
        size={18}
        aria-hidden
        style={{ color: 'var(--ml-color-danger, #b91c1c)', flexShrink: 0, marginTop: 2 }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.95rem', fontWeight: 700 }}>
          {title ?? 'This could not be loaded'}
        </div>
        <div
          style={{ fontSize: '0.85rem', color: MUTED_INK, marginTop: '0.25rem', lineHeight: 1.5 }}
        >
          {message}
        </div>
        {retry ? (
          <button type="button" onClick={retry} style={{ ...accentButton, marginTop: '0.7rem' }}>
            <RefreshCw size={14} aria-hidden />
            {retryLabel ?? 'Try again'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** "3:42 PM" today, "Aug 30, 3:42 PM" any other day. */
export function formatAsOf(asOf: Date | string | number, now: Date = new Date()): string {
  const date = asOf instanceof Date ? asOf : new Date(asOf);
  if (Number.isNaN(date.getTime())) return 'an unknown time';
  const sameDay = date.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat('en-US', {
    ...(sameDay ? {} : { month: 'short', day: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function Stale({ asOf, children, refresh, refreshLabel }: SurfaceStaleProps) {
  const date = asOf instanceof Date ? asOf : new Date(asOf);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {children}
      <p
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          margin: 0,
          fontSize: '0.75rem',
          color: MUTED_INK,
        }}
      >
        <span>
          As of{' '}
          <time dateTime={Number.isNaN(date.getTime()) ? undefined : date.toISOString()}>
            {formatAsOf(asOf)}
          </time>
        </span>
        {refresh ? (
          <button type="button" onClick={refresh} style={quietButton}>
            <RefreshCw size={12} aria-hidden />
            {refreshLabel ?? 'Refresh'}
          </button>
        ) : null}
      </p>
    </div>
  );
}

function renderState(props: SurfaceStateProps): React.ReactNode {
  switch (props.state) {
    case 'loading':
      return <Loading {...props} />;
    case 'empty':
      return <Empty {...props} />;
    case 'not-connected':
      return <NotConnected {...props} />;
    case 'error':
      return <ErrorSurface {...props} />;
    case 'stale':
      return <Stale {...props} />;
    default:
      // Unreachable by type; a state the kit does not know draws nothing
      // rather than throwing inside a workspace body.
      return null;
  }
}

export function SurfaceState(props: SurfaceStateProps) {
  const body = renderState(props);
  return (
    <div
      className={props.className}
      style={{ width: '100%', ...props.style }}
      data-testid={props['data-testid']}
      data-surface-state={props.state}
    >
      {body}
    </div>
  );
}
