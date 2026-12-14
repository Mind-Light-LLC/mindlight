import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { WorkspaceChromeHeader } from '@components/ui/workspace';
import { accentCta } from '@styles/accentCta';
import { radius, typography } from '@styles/tokens';

/**
 * Canonical Workspace Page Header Stencil (`WorkspacePageHeader`).
 *
 * Composes `WorkspaceChromeHeader` (Fraunces serif title, Manrope subtitle,
 * left accent bar, and animated bottom accent underline) with standardized
 * eyebrow, status pill, primary action, and secondary action slots.
 *
 * Uses `--ml-color-*` scene-native tokens only (DR-001, DR-002, DR-004).
 * No raw hex color literals, no `any`, no em dashes.
 */

export interface WorkspaceHeaderAction {
  readonly label: string;
  readonly onClick: () => void;
  readonly icon?: LucideIcon;
  readonly disabled?: boolean;
  readonly 'aria-label'?: string;
}

export interface WorkspacePageHeaderProps {
  /** Primary workspace or sub-view title (rendered in Fraunces serif). */
  readonly title: string;
  /** Optional descriptive subtitle (rendered in Manrope muted ink). */
  readonly subtitle?: string;
  /** Optional uppercase eyebrow label rendered above the title. */
  readonly eyebrow?: string;
  /** Optional status pill or badge rendered beside the eyebrow. */
  readonly badge?: React.ReactNode;
  /** Workspace accent hex (for example `#9B59B6` for Grants). */
  readonly accent?: string;
  /** Primary call-to-action button (one primary action per screen per 00-foundation.md). */
  readonly primaryAction?: WorkspaceHeaderAction;
  /** Optional subordinate secondary action button. */
  readonly secondaryAction?: WorkspaceHeaderAction;
  /** Optional custom right-side slot rendered alongside actions. */
  readonly actions?: React.ReactNode;
  readonly 'data-testid'?: string;
}

const MUTED_INK = 'var(--ml-color-text-muted, #6b6a64)';
const PRIMARY_INK = 'var(--ml-color-text-primary, #1a1a17)';
const SUBTLE_BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.14))';
const ELEVATED_BG = 'var(--ml-elev-1, rgba(255, 255, 255, 0.72))';

export const WorkspacePageHeader: React.FC<WorkspacePageHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  badge,
  accent,
  primaryAction,
  secondaryAction,
  actions,
  'data-testid': testId = 'workspace-page-header',
}) => {
  const ctaPalette = accent ? accentCta(accent) : null;
  const PrimaryIcon = primaryAction?.icon;
  const SecondaryIcon = secondaryAction?.icon;

  const renderedActions =
    primaryAction || secondaryAction || actions ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        {secondaryAction ? (
          <button
            type="button"
            data-ml-action="workspace_header.secondary_cta"
            onClick={secondaryAction.onClick}
            disabled={secondaryAction.disabled}
            aria-label={secondaryAction['aria-label'] ?? secondaryAction.label}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              minHeight: 40,
              padding: '0.5rem 1rem',
              borderRadius: radius.full,
              border: `1px solid ${ctaPalette?.borderSoft ?? SUBTLE_BORDER}`,
              background: ELEVATED_BG,
              color: PRIMARY_INK,
              fontSize: typography.sm,
              fontWeight: typography.semibold,
              cursor: secondaryAction.disabled ? 'not-allowed' : 'pointer',
              opacity: secondaryAction.disabled ? 0.55 : 1,
            }}
          >
            {SecondaryIcon ? <SecondaryIcon size={15} aria-hidden="true" /> : null}
            {secondaryAction.label}
          </button>
        ) : null}
        {primaryAction ? (
          <button
            type="button"
            data-ml-action="workspace_header.primary_cta"
            onClick={primaryAction.onClick}
            disabled={primaryAction.disabled}
            aria-label={primaryAction['aria-label'] ?? primaryAction.label}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              minHeight: 40,
              padding: '0.55rem 1.15rem',
              borderRadius: radius.full,
              border: `1px solid ${ctaPalette?.fill ?? PRIMARY_INK}`,
              background: ctaPalette?.fill ?? PRIMARY_INK,
              color: ctaPalette?.ink ?? 'var(--ml-elev-0, #fcfcfa)',
              fontSize: typography.sm,
              fontWeight: typography.bold,
              cursor: primaryAction.disabled ? 'not-allowed' : 'pointer',
              opacity: primaryAction.disabled ? 0.55 : 1,
            }}
          >
            {PrimaryIcon ? <PrimaryIcon size={15} aria-hidden="true" /> : null}
            {primaryAction.label}
          </button>
        ) : null}
        {actions}
      </div>
    ) : undefined;

  return (
    <div
      data-testid={testId}
      data-ph-safe=""
      style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}
    >
      {eyebrow || badge ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            paddingLeft: '0.85rem',
          }}
        >
          {eyebrow ? (
            <span
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                letterSpacing: typography.wider,
                textTransform: 'uppercase',
                color: MUTED_INK,
              }}
            >
              {eyebrow}
            </span>
          ) : null}
          {badge}
        </div>
      ) : null}
      <WorkspaceChromeHeader
        title={title}
        subtitle={subtitle}
        accent={accent}
        actions={renderedActions}
      />
    </div>
  );
};
