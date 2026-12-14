/**
 * Workspace glass material tiers + motion scale.
 *
 * Three tiers, defined once and consumed everywhere a workspace surface
 * needs glass (the 2026-06-10 workspace IA reshape slugs all build on this):
 *
 *   chrome  - nav, headers, docks (strongest blur, lifted shadow)
 *   surface - cards, rails, panels (quietest material)
 *   overlay - popovers, modals, tooltips (near-opaque plate + scrim color)
 *
 * Values are var(--ml-glass-...) references with literal fallbacks so the
 * CSS contract in src/styles/theme-contract.css stays the single value
 * source while inline-style consumers keep working with no provider.
 *
 * Layering rule: glass applies to floating layers only, never the base
 * content canvas, so nested blur stacking does not occur. Overlay-on-chrome
 * stacking uses the existing zIndex scale from src/styles/tokens.ts.
 */

export type GlassTier = 'chrome' | 'surface' | 'overlay';

export interface GlassTierTokens {
  /** Translucent fill behind backdrop-filter. */
  bg: string;
  /** Opaque fallback fill when backdrop-filter is unsupported. */
  bgSolid: string;
  /** backdrop-filter value (blur + saturate). Never animate this. */
  blur: string;
  /** Hairline border (full border shorthand, low alpha). */
  border: string;
  /** Inset top highlight (box-shadow fragment, light from above). */
  innerHighlight: string;
  /** Low-alpha drop shadow tuned per tier. */
  shadow: string;
  /** Overlay tier only: dim color for a backdrop behind modal surfaces. */
  scrim?: string;
}

const tierBlur = (tier: GlassTier, blurPx: string, saturation: string): string =>
  `blur(var(--ml-glass-${tier}-blur, ${blurPx})) saturate(var(--ml-glass-${tier}-saturation, ${saturation}))`;

export const glass: Record<GlassTier, GlassTierTokens> = {
  chrome: {
    bg: 'var(--ml-glass-chrome-bg, rgba(255, 255, 255, 0.78))',
    bgSolid: 'var(--ml-glass-chrome-bg-solid, #f4f4f5)',
    blur: tierBlur('chrome', '18px', '1.4'),
    border: '1px solid var(--ml-glass-chrome-border, rgba(15, 23, 42, 0.08))',
    innerHighlight: 'inset 0 1px 0 var(--ml-glass-chrome-highlight, rgba(255, 255, 255, 0.65))',
    shadow: 'var(--ml-glass-chrome-shadow, 0 12px 32px rgba(15, 23, 42, 0.10))',
  },
  surface: {
    bg: 'var(--ml-glass-surface-bg, rgba(255, 255, 255, 0.66))',
    bgSolid: 'var(--ml-glass-surface-bg-solid, #fafafa)',
    blur: tierBlur('surface', '12px', '1.2'),
    border: '1px solid var(--ml-glass-surface-border, rgba(15, 23, 42, 0.07))',
    innerHighlight: 'inset 0 1px 0 var(--ml-glass-surface-highlight, rgba(255, 255, 255, 0.55))',
    shadow: 'var(--ml-glass-surface-shadow, 0 8px 24px rgba(15, 23, 42, 0.08))',
  },
  overlay: {
    bg: 'var(--ml-glass-overlay-bg, rgba(255, 255, 255, 0.92))',
    bgSolid: 'var(--ml-glass-overlay-bg-solid, #ffffff)',
    blur: tierBlur('overlay', '24px', '1.4'),
    border: '1px solid var(--ml-glass-overlay-border, rgba(15, 23, 42, 0.10))',
    innerHighlight: 'inset 0 1px 0 var(--ml-glass-overlay-highlight, rgba(255, 255, 255, 0.85))',
    shadow: 'var(--ml-glass-overlay-shadow, 0 18px 48px rgba(15, 23, 42, 0.16))',
    scrim: 'var(--ml-glass-overlay-scrim, rgba(15, 23, 42, 0.32))',
  },
};

export interface GlassMotionTokens {
  /** Micro-interactions: hover fills, tooltip fades. */
  fast: '150ms';
  /** Standard surface transitions. */
  base: '200ms';
  easing: 'ease-out';
}

/**
 * Workspace motion scale. Animate opacity and transform only; never animate
 * blur or layout properties (width, height, padding, top/left).
 */
export const motion: GlassMotionTokens = {
  fast: '150ms',
  base: '200ms',
  easing: 'ease-out',
};
