import React from 'react';
import { X } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { GlassSheet, type GlassSheetSide } from '../glass/GlassSheet';
import type { ModalLayer } from '../modal/overlayRuntime';

/**
 * Canonical Workspace Drawer Shell Stencil (`WorkspaceDrawerShell`).
 *
 * Composes `<GlassSheet>` (satisfying DR-008 `dialog_contract_gate` by
 * construction: portal, focus trap, Escape top-most dismissal, scroll lock,
 * and overlay stack) with a standardized sticky header (optional eyebrow,
 * Fraunces serif title, subtitle, and 44x44px accessible close button),
 * scrollable body region, and optional sticky footer for governed actions.
 *
 * Uses `--ml-color-*` scene-native tokens only. No raw hex literals, no `any`,
 * no em dashes.
 */

export interface WorkspaceDrawerShellProps {
  /** Whether the drawer is open. */
  readonly open: boolean;
  /** Dismissal callback invoked on Escape, scrim click, or close button click. */
  readonly onClose: () => void;
  /** Visible and accessible drawer title (rendered in Fraunces serif). */
  readonly title: string;
  /** Optional subtitle below the drawer title. */
  readonly subtitle?: React.ReactNode;
  /** Optional uppercase eyebrow above the drawer title. */
  readonly eyebrow?: string;
  /** Optional workspace accent hex for top accent hairline. */
  readonly accent?: string;
  /** Side of the viewport (`right` default or `bottom`). */
  readonly side?: GlassSheetSide;
  /** Max width when `side === 'right'` (defaults to `'520px'`). */
  readonly width?: string;
  /** Overlay stacking rung (defaults to `'modal'`). */
  readonly layer?: ModalLayer;
  /** Optional header badge or extra controls next to the close button. */
  readonly headerActions?: React.ReactNode;
  /** Optional sticky footer for primary/secondary drawer actions. */
  readonly footer?: React.ReactNode;
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly 'data-testid'?: string;
}

const PRIMARY_INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED_INK = 'var(--ml-color-text-muted, #6b6a64)';
const SUBTLE_BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.1))';
const INK_WASH = 'color-mix(in srgb, var(--ml-color-text-primary, #1a1a17) 6%, transparent)';

export const WorkspaceDrawerShell: React.FC<WorkspaceDrawerShellProps> = ({
  open,
  onClose,
  title,
  subtitle,
  eyebrow,
  accent,
  side = 'right',
  width = '520px',
  layer = 'modal',
  headerActions,
  footer,
  children,
  className,
  style,
  'data-testid': testId = 'workspace-drawer-shell',
}) => {
  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label={title}
      side={side}
      layer={layer}
      className={className}
      data-testid={testId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: 0,
        ...(side === 'right' ? { width: `min(100vw, ${width})`, maxWidth: '100vw' } : {}),
        ...style,
      }}
    >
      {accent ? (
        <div
          aria-hidden="true"
          style={{
            height: 3,
            width: '100%',
            background: accent,
            flexShrink: 0,
          }}
        />
      ) : null}

      <header
        data-ph-safe=""
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          padding: '1.25rem 1.5rem 1rem',
          borderBottom: `1px solid ${SUBTLE_BORDER}`,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: 0 }}>
          {eyebrow ? (
            <span
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                letterSpacing: typography.wider,
                textTransform: 'uppercase',
                color: accent ?? MUTED_INK,
              }}
            >
              {eyebrow}
            </span>
          ) : null}
          <h2
            style={{
              margin: 0,
              fontFamily: typography.serif,
              fontSize: typography.xl,
              fontWeight: typography.bold,
              color: PRIMARY_INK,
              letterSpacing: typography.tight,
            }}
          >
            {title}
          </h2>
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            data-testid={`${testId}-close`}
            data-ml-action="drawer.close"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              borderRadius: radius.full,
              border: `1px solid ${SUBTLE_BORDER}`,
              background: INK_WASH,
              color: PRIMARY_INK,
              cursor: 'pointer',
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        data-testid={`${testId}-body`}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {children}
      </div>

      {footer ? (
        <footer
          data-testid={`${testId}-footer`}
          data-ph-safe=""
          style={{
            padding: '1rem 1.5rem',
            borderTop: `1px solid ${SUBTLE_BORDER}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.65rem',
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          {footer}
        </footer>
      ) : null}
    </GlassSheet>
  );
};
