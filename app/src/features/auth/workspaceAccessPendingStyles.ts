import type React from 'react';

/**
 * Styling for the warm "Access pending" recognition screen. Extracted from the
 * page component to keep it under the modularity target. Matches the Paper and
 * Ink glass theme already used across the workspace signup surfaces.
 */

export const pageStyle: React.CSSProperties = {
  minHeight: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  background:
    'radial-gradient(ellipse 120% 80% at 50% -20%, rgba(212, 175, 55, 0.14) 0%, transparent 55%), linear-gradient(180deg, #faf6ec 0%, #f0e8d8 45%, #ebe3d4 100%)',
  fontFamily: '"Manrope", sans-serif',
  paddingLeft: '1.25rem',
  paddingRight: '1.25rem',
  paddingBottom: '0.35rem',
  boxSizing: 'border-box',
};

export const columnStyle: React.CSSProperties = {
  flex: '1 1 auto',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  maxWidth: '480px',
  paddingTop: 'clamp(1.25rem, 4vh, 2rem)',
  paddingBottom: '0.25rem',
  gap: '0.55rem',
  boxSizing: 'border-box',
};

export const cardStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '480px',
  borderRadius: '22px',
  padding: 'clamp(1.6rem, 3vh, 2.3rem) clamp(1.35rem, 2.2vw, 1.85rem)',
  background:
    'linear-gradient(165deg, rgba(255, 255, 255, 0.82) 0%, rgba(252, 248, 238, 0.72) 100%)',
  border: '1px solid rgba(212, 175, 55, 0.22)',
  backdropFilter: 'blur(18px) saturate(1.12)',
  WebkitBackdropFilter: 'blur(18px) saturate(1.12)',
  boxShadow:
    '0 12px 40px rgba(28, 23, 15, 0.08), 0 0 0 1px rgba(255, 255, 255, 0.6) inset, 0 1px 0 rgba(255, 255, 255, 0.9) inset',
  textAlign: 'center',
};

export const eyebrowStyle: React.CSSProperties = {
  margin: '0 0 0.85rem',
  fontSize: '0.7rem',
  fontWeight: 800,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: 'rgba(165, 124, 28, 0.95)',
};

/** Circular frame that holds the org logo, or a monogram when there is no logo. */
export const logoFrameStyle: React.CSSProperties = {
  width: '76px',
  height: '76px',
  margin: '0 auto 0.95rem',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  overflow: 'hidden',
  background: 'linear-gradient(155deg, #fbf3da 0%, #f1e2b4 100%)',
  border: '1px solid rgba(212, 175, 55, 0.4)',
  boxShadow: '0 6px 18px rgba(184, 148, 31, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
};

export const logoImgStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
};

export const monogramStyle: React.CSSProperties = {
  fontSize: '1.9rem',
  fontWeight: 800,
  color: '#9a7415',
  lineHeight: 1,
};

export const orgNameStyle: React.CSSProperties = {
  margin: '0 0 0.2rem',
  fontSize: '1.55rem',
  lineHeight: 1.15,
  color: '#0B0B0B',
  fontWeight: 700,
};

export const headlineStyle: React.CSSProperties = {
  margin: '0 0 0.7rem',
  fontSize: '0.95rem',
  fontWeight: 600,
  color: 'rgba(154, 116, 21, 0.95)',
};

export const bodyStyle: React.CSSProperties = {
  margin: '0 0 1.15rem',
  fontSize: '14px',
  lineHeight: 1.65,
  color: '#3d3832',
};

export const signedInBoxStyle: React.CSSProperties = {
  marginBottom: '1.15rem',
  padding: '12px 14px',
  borderRadius: '14px',
  background: 'rgba(255, 255, 255, 0.55)',
  border: '1px solid rgba(212, 175, 55, 0.18)',
  fontSize: '12px',
  lineHeight: 1.55,
  color: '#3e3e3c',
  backdropFilter: 'blur(8px)',
};

export const ctaColumnStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '0.85rem',
  width: '100%',
};

export const primaryCtaStyle: React.CSSProperties = {
  alignSelf: 'center',
  width: '100%',
  maxWidth: '380px',
  boxSizing: 'border-box',
  justifyContent: 'center',
  textAlign: 'center',
  color: '#0B0B0B',
  fontWeight: 800,
  borderColor: 'rgba(100, 78, 12, 0.35)',
  background: 'linear-gradient(145deg, #ecd078 0%, #d4af37 42%, #b8941f 100%)',
  boxShadow: '0 6px 22px rgba(212, 175, 55, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.45)',
};

export const secondaryCtaStyle: React.CSSProperties = {
  alignSelf: 'center',
  width: '100%',
  maxWidth: '380px',
  boxSizing: 'border-box',
  justifyContent: 'center',
  textAlign: 'center',
  fontWeight: 600,
};

/** Shimmer placeholders shown while the org name and logo resolve. */
export const skeletonLogoStyle: React.CSSProperties = {
  ...logoFrameStyle,
  border: '1px solid rgba(212, 175, 55, 0.22)',
  background:
    'linear-gradient(100deg, rgba(241, 226, 180, 0.45) 30%, rgba(255, 250, 235, 0.85) 50%, rgba(241, 226, 180, 0.45) 70%)',
  backgroundSize: '200% 100%',
  animation: 'mlPendingShimmer 1.3s ease-in-out infinite',
};

export const skeletonNameStyle: React.CSSProperties = {
  width: '60%',
  height: '1.35rem',
  margin: '0 auto 0.9rem',
  borderRadius: '8px',
  background:
    'linear-gradient(100deg, rgba(225, 210, 170, 0.5) 30%, rgba(255, 250, 235, 0.9) 50%, rgba(225, 210, 170, 0.5) 70%)',
  backgroundSize: '200% 100%',
  animation: 'mlPendingShimmer 1.3s ease-in-out infinite',
};

/** Injected once so the shimmer keyframes and entrance fade are available. */
export const keyframesCss = `
@keyframes mlPendingShimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes mlPendingFadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.ml-pending-card { animation: mlPendingFadeIn 0.5s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .ml-pending-card { animation: none; }
  .ml-pending-shimmer { animation: none !important; }
}
`;
