/**
 * Canonical reusable card frame for inline Phil chat cards.
 * Driven by scene CSS custom properties (`--scene-surface-card`, `--scene-ink`,
 * `--scene-border`) with optional workspace accent tint (`workspaceAccent.phil` default).
 * No `any`. No em dashes.
 */
import React from 'react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { tint, workspaceAccent } from '@styles/palette';

export interface PhilCardShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  accentHex?: string;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  subtitleTestId?: string;
  className?: string;
  style?: React.CSSProperties;
  dataAttributes?: Readonly<Record<`data-${string}`, string>>;
}

const HEX_RE = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
const INK = 'var(--scene-ink, var(--ml-color-text-primary))';
const INK_MUTED = 'var(--scene-ink-muted, var(--ml-color-text-muted))';
const BORDER = 'var(--scene-border, var(--ml-color-border-subtle))';

const FLEX_WRAP: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center' };
const HEADER_STYLE: React.CSSProperties = {
  ...FLEX_WRAP,
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.85rem 1rem',
  borderBottom: `1px solid ${BORDER}`,
};
const FOOTER_STYLE: React.CSSProperties = {
  ...FLEX_WRAP,
  justifyContent: 'flex-end',
  gap: '0.5rem',
  padding: '0.75rem 1rem',
  borderTop: `1px solid ${BORDER}`,
};
const TITLE_STYLE: React.CSSProperties = {
  margin: 0,
  fontSize: '0.875rem',
  fontWeight: 700,
  lineHeight: 1.3,
  color: INK,
};
const SUBTITLE_STYLE: React.CSSProperties = {
  marginTop: '0.125rem',
  fontSize: '0.75rem',
  lineHeight: 1.4,
  color: INK_MUTED,
};
const ICON_BASE: React.CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: 9,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const resolveAccentHex = (hex?: string): string => {
  const t = hex?.trim();
  return t && HEX_RE.test(t) ? (t.startsWith('#') ? t : `#${t}`) : workspaceAccent.phil;
};

export const PhilCardShell: React.FC<PhilCardShellProps> = (props) => {
  const { title, subtitle, accentHex, badge, footer, testId = 'phil-card-shell', children } = props;
  const { icon, subtitleTestId, className, style, dataAttributes } = props;
  const resolvedAccent = resolveAccentHex(accentHex);
  const glassBase = accentGlass(resolvedAccent, 'surface');
  const fallbackBg = String(glassBase.background ?? neutralGlass('surface').background);
  const cardStyle: React.CSSProperties = {
    ...glassBase,
    background: `var(--scene-surface-card, ${fallbackBg})`,
    color: INK,
    border: `1px solid var(--scene-border, ${tint(resolvedAccent, 0.24)})`,
    borderRadius: 14,
    overflow: 'hidden',
    ...style,
  };
  const iconStyle: React.CSSProperties = {
    ...ICON_BASE,
    background: tint(resolvedAccent, 0.12),
    color: resolvedAccent,
  };

  return (
    <section
      data-testid={testId}
      data-accent-hex={resolvedAccent}
      aria-label={typeof title === 'string' ? title : undefined}
      className={className}
      style={cardStyle}
      {...dataAttributes}
    >
      <header style={HEADER_STYLE}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: 1, minWidth: 0 }}>
          {icon ? <div style={iconStyle}>{icon}</div> : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={TITLE_STYLE}>{title}</h3>
            {subtitle ? (
              <div data-testid={subtitleTestId} style={SUBTITLE_STYLE}>
                {subtitle}
              </div>
            ) : null}
          </div>
        </div>
        {badge ? <div style={{ ...FLEX_WRAP, gap: '0.375rem' }}>{badge}</div> : null}
      </header>
      {children !== undefined && children !== null && children !== false ? (
        <div style={{ padding: '0.85rem 1rem' }}>{children}</div>
      ) : null}
      {footer ? <footer style={FOOTER_STYLE}>{footer}</footer> : null}
    </section>
  );
};
