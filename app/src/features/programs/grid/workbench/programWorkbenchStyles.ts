/**
 * Semantic inline style tokens for Programs card workbenches.
 * Uses `--ml-color-*` theme variables and `@styles/tokens` with Programs teal `#0d9488`
 * washes so both Morning and Evening scenes preserve accessible contrast.
 */
import type { CSSProperties } from 'react';
import { radius, tint, typography } from '@styles/tokens';

const PROGRAMS_TEAL = '#0d9488';

export const workbenchStyles: Readonly<Record<string, CSSProperties>> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    color: 'var(--ml-color-text-primary)',
    fontFamily: typography.family,
  },
  headerCard: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    padding: '0.95rem 1.1rem',
    borderRadius: radius.lg,
    background: 'var(--ml-color-surface-card)',
    border: '1px solid var(--ml-color-border-subtle)',
  },
  eyebrow: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: 'var(--ml-color-text-muted)',
    margin: 0,
  },
  heading: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: 'var(--ml-color-text-primary)',
    margin: '0.15rem 0 0',
  },
  subcopy: {
    fontSize: typography.sm,
    color: 'var(--ml-color-text-muted)',
    margin: '0.2rem 0 0',
  },
  receiptBanner: {
    padding: '0.65rem 0.9rem',
    borderRadius: radius.md,
    border: `1px solid ${PROGRAMS_TEAL}`,
    background: tint(PROGRAMS_TEAL, 0.12),
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  sectionCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
    padding: '0.95rem 1.1rem',
    borderRadius: radius.lg,
    background: 'var(--ml-color-surface-card)',
    border: '1px solid var(--ml-color-border-subtle)',
  },
  rowCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.6rem',
    padding: '0.85rem 1rem',
    borderRadius: radius.md,
    background: 'var(--ml-color-surface-card)',
    border: '1px solid var(--ml-color-border-subtle)',
  },
  rowTop: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.6rem',
  },
  pillGroup: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '0.4rem',
  },
  actionRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '0.45rem',
  },
  formRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: '0.55rem',
  },
  fieldCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem',
    flex: '1 1 140px',
  },
  label: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: 'var(--ml-color-text-muted)',
  },
  input: {
    height: '36px',
    padding: '0 0.65rem',
    borderRadius: radius.md,
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.sm,
  },
  meterTrack: {
    width: '100%',
    height: '8px',
    borderRadius: '999px',
    background: tint(PROGRAMS_TEAL, 0.14),
    overflow: 'hidden',
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.2rem 0.55rem',
    borderRadius: '999px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: tint(PROGRAMS_TEAL, 0.1),
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
};

export function pillButtonStyle(active: boolean): CSSProperties {
  return {
    minHeight: '32px',
    padding: '0.3rem 0.75rem',
    borderRadius: '999px',
    border: `1px solid ${active ? PROGRAMS_TEAL : 'var(--ml-color-border-subtle)'}`,
    background: active ? tint(PROGRAMS_TEAL, 0.16) : 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.xs,
    fontWeight: active ? typography.bold : typography.medium,
    cursor: 'pointer',
  };
}

export function primaryActionStyle(disabled = false): CSSProperties {
  return {
    minHeight: '34px',
    padding: '0.35rem 0.85rem',
    borderRadius: '999px',
    border: `1px solid ${PROGRAMS_TEAL}`,
    background: tint(PROGRAMS_TEAL, 0.18),
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.xs,
    fontWeight: typography.bold,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1,
  };
}

export function portalActionStyle(): CSSProperties {
  return {
    minHeight: '34px',
    padding: '0.35rem 0.85rem',
    borderRadius: '999px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    cursor: 'pointer',
  };
}
