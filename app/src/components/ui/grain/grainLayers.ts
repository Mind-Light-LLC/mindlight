/**
 * The grain and dither layers, as plain CSS values.
 *
 * Lives in `components/ui` rather than in the creation kit because grain is a
 * surface treatment, not a creation concern: the record covers use it, and so
 * does the design-partner strip above the public nav. One definition means the
 * texture reads the same everywhere it appears instead of being re-tuned per
 * surface until the surfaces disagree.
 *
 * PURE: strings and numbers, no React, so a pure module can import it.
 */

export type GrainTexture = 'dither' | 'grain';

/**
 * Fractal noise as an inline SVG data URI: no request, no asset, and it tiles,
 * so a strip 44px tall and a cover band 118px tall get the same grain size.
 */
export const GRAIN_NOISE_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** Halftone dot grid: one dot per cell, tinted by `currentColor`. */
export const DITHER_DOT_LAYER = 'radial-gradient(currentColor 0.5px, transparent 0.6px)';
export const DITHER_CELL = '3px 3px';

/** How strongly each texture reads. Dither is coarser, so it sits lighter. */
export const TEXTURE_OPACITY: Record<GrainTexture, number> = {
  dither: 0.3,
  grain: 0.24,
};
