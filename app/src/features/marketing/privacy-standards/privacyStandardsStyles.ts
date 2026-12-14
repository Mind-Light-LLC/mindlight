import { SURFACE } from '@styles/pageSurface';

export const FONT_STACK = '"Manrope", sans-serif';

export const C = {
  bg: SURFACE.vellum, // same token the navbar paints, so the two cannot drift
  card: '#FFFFFF',
  text: '#1A1A1A',
  muted: '#6B6A63',
  gold: '#D4AF37',
  goldDeep: '#7A5E12',
  border: 'rgba(26, 26, 24, 0.10)',
  shadow: '0 8px 32px rgba(28, 28, 24, 0.05), 0 1px 2px rgba(28, 28, 24, 0.02)',
  shadowHover: '0 16px 48px rgba(28, 28, 24, 0.08), 0 2px 4px rgba(28, 28, 24, 0.03)',
};

export const easeOut = [0.22, 1, 0.36, 1];

export const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
    },
  },
};

export const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: easeOut },
  },
};
