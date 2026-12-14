/**
 * Style objects shared by SidePortalSetupView so the view stays well below
 * the 300 effective-line modularity target. No em dashes.
 */
import type React from 'react';
import { sidePortalStyles } from './sidePortalStyles';

export const setupViewStyles = {
  stackWell: {
    ...sidePortalStyles.wellBox,
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  } satisfies React.CSSProperties,
  previewCard: {
    ...sidePortalStyles.sectionCard,
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  } satisfies React.CSSProperties,
  labelColumn: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    fontSize: '12px',
    fontWeight: 600,
  } satisfies React.CSSProperties,
  choiceBtn: (selected: boolean): React.CSSProperties => ({
    minHeight: '34px',
    padding: '6px 8px',
    borderRadius: '9px',
    border: selected
      ? '2px solid var(--ml-color-text-primary)'
      : '1px solid var(--ml-color-border-subtle)',
    background: selected ? 'var(--ml-color-bg-elevated)' : 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: '11.5px',
    fontWeight: selected ? 700 : 600,
    cursor: 'pointer',
  }),
  progressTrack: {
    height: '8px',
    borderRadius: '999px',
    background: 'var(--ml-color-bg-app)',
    overflow: 'hidden',
  } satisfies React.CSSProperties,
  progressFill: {
    height: '100%',
    background: 'var(--ml-workspace-accent, var(--ml-color-accent-gold))',
  } satisfies React.CSSProperties,
  approverRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '11px',
    color: 'var(--ml-color-text-muted)',
  } satisfies React.CSSProperties,
  liveDraftLaunchBtn: {
    ...sidePortalStyles.sectionCard,
    fontSize: '12.5px',
    fontWeight: 700,
    cursor: 'pointer',
    textAlign: 'center',
  } satisfies React.CSSProperties,
  eyebrow: {
    fontSize: '10.5px',
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: 'var(--ml-color-text-muted)',
  } satisfies React.CSSProperties,
  titleHeading: {
    margin: '4px 0 0',
    fontFamily: 'Fraunces, Georgia, serif',
    fontSize: '18px',
    fontWeight: 600,
  } satisfies React.CSSProperties,
  inputBox: {
    height: '34px',
    padding: '0 10px',
    borderRadius: '8px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-elevated)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '12px',
  } satisfies React.CSSProperties,
};
