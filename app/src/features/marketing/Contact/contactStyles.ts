import React from 'react';
import { SURFACE } from '@styles/pageSurface';

/**
 * CONTACT PAGE: light theme tokens.
 *
 * /contact renders on the vellum navbar theme, so the page background reads
 * from pageSurface.ts instead of repeating the hex and drifting from the nav.
 * The ink hierarchy mirrors the About and Security pages so every light
 * marketing surface stays on one palette.
 */
export const contactTheme = {
  // Surfaces
  bg: SURFACE.vellum,
  paper: '#FBFAF6',
  panel: '#FFFFFF',

  // Ink hierarchy (text on light)
  ink: '#1A1A1A',
  inkSoft: '#33322E',
  muted: '#6B6A63',
  faint: '#8C8B82',

  // Brand gold, tuned for contrast on cream
  gold: '#B8860B',
  goldLabel: '#7A5E12',
  goldSoft: 'rgba(184, 134, 11, 0.06)',
  goldEdge: 'rgba(184, 134, 11, 0.28)',

  // Lines
  line: 'rgba(26, 26, 24, 0.12)',
  lineSoft: 'rgba(26, 26, 24, 0.06)',

  font: '"Manrope", sans-serif',
} as const;

export const MESSAGE_PLACEHOLDER = 'Tell us what you are working on and how we can help.';

export const SUBMIT_SUCCESS = 'Message sent. We reply within 24 hours.';

export const SUBMIT_ERROR =
  'That message did not send. Please email us directly at contact@mindlight.studio';

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '1.1rem 1.4rem',
  background: contactTheme.panel,
  border: `1px solid ${contactTheme.line}`,
  borderRadius: '14px',
  color: contactTheme.ink,
  fontSize: '0.95rem',
  outline: 'none',
  transition: 'all 0.3s ease',
  fontFamily: contactTheme.font,
  boxSizing: 'border-box',
};

export const inputFocusStyle: React.CSSProperties = {
  border: `1px solid ${contactTheme.goldEdge}`,
  background: contactTheme.panel,
  boxShadow: '0 0 0 3px rgba(184, 134, 11, 0.12)',
};

export const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: '0.75rem',
  fontSize: '0.7rem',
  fontWeight: '700',
  letterSpacing: '0.18em',
  color: contactTheme.muted,
  textTransform: 'uppercase',
  fontFamily: contactTheme.font,
};

export const applyFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
  Object.assign(e.target.style, inputFocusStyle);

export const applyBlur = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
  e.target.style.border = `1px solid ${contactTheme.line}`;
  e.target.style.background = contactTheme.panel;
  e.target.style.boxShadow = 'none';
};
