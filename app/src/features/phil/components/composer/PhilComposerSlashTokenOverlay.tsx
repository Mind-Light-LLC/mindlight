import React from 'react';
import type { LeadingSlashSkillToken } from './usePhilSlashSkills';

/**
 * Shared text metrics for the composer textarea AND its token overlay. The two
 * layers must be metric-identical (font, weight, size, line height, padding) or
 * the gold token paints offset from the real caret/selection. Keep every
 * metric-affecting property here and NOWHERE else.
 */
export const PHIL_COMPOSER_TEXT_METRICS: React.CSSProperties = {
  fontSize: '0.84rem',
  fontFamily: '"Manrope", sans-serif',
  fontWeight: 500,
  lineHeight: 1.35,
  padding: '4px 0.45rem',
  margin: 0,
  boxSizing: 'border-box',
};

interface PhilComposerSlashTokenOverlayProps {
  input: string;
  tokenMatch: LeadingSlashSkillToken;
}

/**
 * Paints the composer text with the leading `/skill` token in highlighted gold.
 * Sits BENEATH the textarea (which turns its own text transparent while a token
 * is active) so typing, caret, and selection stay native. The token span only
 * uses metric-neutral styling (color / background / box-shadow) — never weight
 * or padding, which would desync the overlay from the textarea glyphs.
 */
export const PhilComposerSlashTokenOverlay = ({
  input,
  tokenMatch,
}: PhilComposerSlashTokenOverlayProps) => (
  <div
    aria-hidden
    style={{
      position: 'absolute',
      inset: 0,
      zIndex: 0,
      pointerEvents: 'none',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      overflow: 'hidden',
      color: 'var(--ml-color-text-primary, #171717)',
      ...PHIL_COMPOSER_TEXT_METRICS,
    }}
  >
    {input.slice(0, tokenMatch.start)}
    <span
      style={{
        color: 'var(--ml-color-text-primary, #8b6c2f)',
        background: 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.18))',
        borderRadius: 4,
        boxShadow: '0 0 0 2.5px rgba(212, 175, 55, 0.18)',
      }}
    >
      {tokenMatch.token}
    </span>
    {input.slice(tokenMatch.end)}
  </div>
);
