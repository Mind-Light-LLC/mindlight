import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import type { GlassTier } from '@styles/tokens.glass';
import { GlassCard } from '../glass';
import { SurfaceState } from '../SurfaceState';

/**
 * Canonical Workspace Section Card Stencil (`WorkspaceSectionCard`).
 *
 * Composes `GlassCard` with a standardized section header (optional leading
 * icon tinted to workspace accent, heading, subtitle, status badge, and
 * right-hand action slot), body region, and optional footer.
 *
 * Supports DR-006 state rendering (`loading` skeleton rows or `error` alert
 * with retry) inside the card body so callers do not hand-roll spinners.
 *
 * Uses `--ml-color-*` tokens only. No raw hex literals, no `any`, no em dashes.
 */

export interface WorkspaceSectionCardProps {
  /** Section heading. */
  readonly title: React.ReactNode;
  /** Optional supporting line below the heading. */
  readonly subtitle?: React.ReactNode;
  /** Optional leading icon rendered next to the heading. */
  readonly icon?: LucideIcon;
  /** Optional badge or count pill rendered beside the heading. */
  readonly badge?: React.ReactNode;
  /** Optional right-aligned header controls (filter pills, action button, etc.). */
  readonly actions?: React.ReactNode;
  /** Optional footer slot rendered beneath a subtle hairline divider. */
  readonly footer?: React.ReactNode;
  /** Workspace accent hex for glass border tint and icon colour. */
  readonly accent?: string | null;
  /** Glass material tier (`surface` default). */
  readonly tier?: GlassTier;
  /** Optional DR-006 body state (`ready` default, `loading`, or `error`). */
  readonly state?: 'ready' | 'loading' | 'error';
  readonly errorMessage?: React.ReactNode;
  readonly onRetry?: () => void;
  readonly loadingRows?: number;
  readonly padding?: string;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly children?: React.ReactNode;
  readonly 'data-testid'?: string;
}

const PRIMARY_INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED_INK = 'var(--ml-color-text-muted, #6b6a64)';
const SUBTLE_BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';

export const WorkspaceSectionCard: React.FC<WorkspaceSectionCardProps> = ({
  title,
  subtitle,
  icon: Icon,
  badge,
  actions,
  footer,
  accent,
  tier = 'surface',
  state = 'ready',
  errorMessage,
  onRetry,
  loadingRows = 3,
  padding = '1.35rem 1.5rem',
  className,
  style,
  children,
  'data-testid': testId = 'workspace-section-card',
}) => {
  const iconTone = accent ?? PRIMARY_INK;

  return (
    <GlassCard
      tier={tier}
      accent={accent}
      className={className}
      data-testid={testId}
      style={{
        borderRadius: radius['2xl'],
        padding,
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        ...style,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '0.85rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {Icon ? (
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: iconTone,
                }}
              >
                <Icon size={18} />
              </span>
            ) : null}
            <h3
              style={{
                margin: 0,
                fontSize: typography.lg,
                fontWeight: typography.bold,
                color: PRIMARY_INK,
                letterSpacing: typography.tight,
              }}
            >
              {title}
            </h3>
            {badge}
          </div>
          {subtitle ? (
            <p
              style={{
                margin: 0,
                fontSize: typography.sm,
                color: MUTED_INK,
                lineHeight: typography.relaxed,
              }}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            {actions}
          </div>
        ) : null}
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: 0 }}>
        {state === 'loading' ? (
          <SurfaceState
            state="loading"
            shape="rows"
            lines={loadingRows}
            label={typeof title === 'string' ? `Loading ${title}` : 'Loading section'}
          />
        ) : state === 'error' ? (
          <SurfaceState
            state="error"
            message={errorMessage ?? 'Could not load this section.'}
            retry={onRetry}
          />
        ) : (
          children
        )}
      </div>

      {footer ? (
        <footer
          style={{
            borderTop: `1px solid ${SUBTLE_BORDER}`,
            paddingTop: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          {footer}
        </footer>
      ) : null}
    </GlassCard>
  );
};
