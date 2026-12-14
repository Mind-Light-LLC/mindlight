/**
 * Blog visual tokens. Matches the public marketing surface (vellum ground,
 * ink text, gold accents, Manrope UI labels) and adds a serif reading face
 * for long-form article bodies. Status colors are semantic and reserved for
 * the turn-outcome pills inside posts; gold stays the brand accent.
 */
import type { CSSProperties } from 'react';

export const BLOG = {
  bg: '#F5F5F0',
  card: '#FFFFFF',
  ink: '#1A1A1A',
  muted: '#6B6A63',
  hair: 'rgba(26, 26, 24, 0.10)',
  gold: '#D4AF37',
  goldDeep: '#7A5E12',
  goldSoft: 'rgba(212, 175, 55, 0.10)',
  ok: '#0E6B5C',
  okSoft: '#E6F0ED',
  warn: '#8A6410',
  warnSoft: '#F6EEDB',
  bad: '#A3372E',
  badSoft: '#F5E4E1',
  shadow: '0 8px 32px rgba(28, 28, 24, 0.05), 0 1px 2px rgba(28, 28, 24, 0.02)',
} as const;

export const SANS = '"Manrope", system-ui, sans-serif';
export const SERIF = 'Charter, "Iowan Old Style", Georgia, "Times New Roman", serif';

export const eyebrowStyle: CSSProperties = {
  fontFamily: SANS,
  fontSize: '0.72rem',
  fontWeight: 800,
  color: BLOG.goldDeep,
  letterSpacing: '0.15em',
  textTransform: 'uppercase',
};

export const articleH2Style: CSSProperties = {
  fontFamily: SERIF,
  fontSize: '1.5rem',
  lineHeight: 1.25,
  fontWeight: 700,
  letterSpacing: '-0.005em',
  color: BLOG.ink,
  margin: '2.6em 0 0.6em',
};

export const articlePStyle: CSSProperties = {
  fontFamily: SERIF,
  fontSize: '1.06rem',
  lineHeight: 1.72,
  color: BLOG.ink,
  margin: '0 0 1.15em',
  maxWidth: '66ch',
};

export const figLabelStyle: CSSProperties = {
  fontFamily: SANS,
  fontSize: '0.68rem',
  fontWeight: 800,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: BLOG.goldDeep,
};

export const figCaptionStyle: CSSProperties = {
  fontFamily: SANS,
  fontSize: '0.82rem',
  lineHeight: 1.55,
  color: BLOG.muted,
  marginTop: 12,
  paddingTop: 10,
  borderTop: `1px solid ${BLOG.hair}`,
};

/** Section number accent used inside article h2 headings. */
export const sectionNumberStyle: CSSProperties = {
  fontFamily: SANS,
  fontSize: '0.9rem',
  fontWeight: 700,
  color: BLOG.goldDeep,
  marginRight: '0.55em',
  verticalAlign: '0.12em',
};
