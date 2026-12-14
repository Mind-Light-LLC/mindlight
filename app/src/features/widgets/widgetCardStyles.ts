/**
 * The widget card's type and spacing, from the token scale only. Ink comes from the
 * theme contract's text variables so a card reads in both scenes; the workspace accent
 * tints the glass edge (GlassCard) and the control borders, never body text, because
 * an accent at text size does not clear 4.5:1 on every ground (DR-001).
 */
import type React from 'react';
import { radius, typography } from '@styles/tokens';

export const INK = 'var(--ml-color-text-primary)';
export const MUTED_INK = 'var(--ml-color-text-muted)';

export const cardStyle: React.CSSProperties = {
  borderRadius: radius['2xl'],
  padding: '1rem 1.1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.6rem',
  minWidth: 0,
};

export const titleStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: typography.serif,
  fontSize: typography.xl,
  fontWeight: typography.semibold,
  letterSpacing: '-0.01em',
  color: INK,
  overflowWrap: 'anywhere',
};

export const metaStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.sm,
  color: MUTED_INK,
  lineHeight: 1.4,
};

export const kindStyle: React.CSSProperties = {
  color: INK,
  fontWeight: typography.bold,
};

export const bodyStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.base,
  lineHeight: 1.45,
  color: INK,
};

export const footerStyle: React.CSSProperties = {
  marginTop: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.5rem',
};

export const chipStyle = (border: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 28,
  padding: '0.2rem 0.65rem',
  borderRadius: radius.pill,
  border: `1px solid ${border}`,
  color: INK,
  fontSize: typography.sm,
  fontWeight: typography.semibold,
  background: 'transparent',
});

/** A 44px target with a visible accent edge. */
export const actionButtonStyle = (accent: string, disabled: boolean): React.CSSProperties => ({
  minHeight: 44,
  padding: '0 1rem',
  borderRadius: radius.pill,
  border: `1px solid ${accent}`,
  background: 'transparent',
  color: INK,
  fontFamily: 'inherit',
  fontSize: typography.sm,
  fontWeight: typography.bold,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.6 : 1,
});

export const levelGroupStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  padding: '0.15rem',
  borderRadius: radius.pill,
  border: '1px solid var(--ml-color-border-subtle)',
};

export const levelRadioStyle = (
  accent: string,
  selected: boolean,
  disabled: boolean,
): React.CSSProperties => ({
  minHeight: 32,
  padding: '0.2rem 0.65rem',
  borderRadius: radius.pill,
  border: selected ? `1px solid ${accent}` : '1px solid transparent',
  background: selected ? 'var(--ml-color-bg-elevated)' : 'transparent',
  color: selected ? INK : MUTED_INK,
  fontFamily: 'inherit',
  fontSize: typography.xs,
  fontWeight: selected ? typography.bold : typography.semibold,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.65 : 1,
});

/**
 * How a run's state reads at a glance. A failed run and a run waiting on a person
 * must not look like a healthy one: each gets its themed ink on the status line and
 * a matching edge on the card. Colour is never the only signal; the status words
 * name the state too.
 */
export type RunTone = 'normal' | 'attention' | 'problem';

const TONE_INK: Record<Exclude<RunTone, 'normal'>, string> = {
  attention: 'var(--ml-color-warning-ink)',
  problem: 'var(--ml-color-danger-ink)',
};

export function runToneStatusStyle(tone: RunTone): React.CSSProperties {
  return tone === 'normal' ? {} : { color: TONE_INK[tone], fontWeight: 600 };
}

export function runToneCardStyle(tone: RunTone): React.CSSProperties {
  return tone === 'normal' ? {} : { borderLeft: `3px solid ${TONE_INK[tone]}` };
}
