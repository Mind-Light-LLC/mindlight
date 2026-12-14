export const PAGE_BG = '#020302';

export const C = {
  bg: PAGE_BG,
  text: '#f5efe0',
  muted: 'rgba(245, 239, 224, 0.55)',
  faint: 'rgba(245, 239, 224, 0.35)',
  border: 'rgba(212, 175, 55, 0.18)',
  gold: '#D4AF37',
} as const;

export const FONT_STACK = '"Manrope", sans-serif';

export const GOLD_GRADIENT = 'linear-gradient(135deg, #D4AF37 0%, #F2D06B 48%, #B58B1A 100%)';

export const goldTextStyle = {
  backgroundImage: GOLD_GRADIENT,
  backgroundClip: 'text',
  WebkitBackgroundClip: 'text',
  color: 'transparent',
  WebkitTextFillColor: 'transparent',
} as const;
