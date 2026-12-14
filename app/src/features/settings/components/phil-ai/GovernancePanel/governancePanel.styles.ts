import type { CSSProperties } from 'react';
import { SETTINGS_THEME as T } from '../../../shell/settingsTheme';

/**
 * Governance tab surfaces.
 *
 * Every value here was a black-at-low-alpha literal (`rgba(0,0,0,0.02)` fills,
 * `rgba(0,0,0,0.08)` hairlines, `#fff` inputs, `#222` text). That is a light
 * theme spelled out by hand, and it does not move: in the evening scene the
 * fills went invisible against the dark canvas and the input text went
 * near-black inside a white box. They read from the settings tokens now, which
 * the scene arms already flip, so this tab follows the canvas.
 */

export const surfaceStyle: CSSProperties = {
  background: T.surface,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '18px',
  padding: '1.5rem',
};

export const panelStyle: CSSProperties = {
  ...surfaceStyle,
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
};

export const pillStyle = (background: string, color: string): CSSProperties => ({
  background,
  color,
  padding: '0.35rem 0.7rem',
  borderRadius: '999px',
  fontSize: '0.68rem',
  fontWeight: 800,
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
});
