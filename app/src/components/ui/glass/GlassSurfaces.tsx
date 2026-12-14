import React from 'react';
import { radius as radiusScale } from '@styles/tokens';
import styles from './glass.module.css';

/**
 * Workspace glass surfaces (one internal base, three named tiers).
 *
 * - GlassChrome: nav, headers, docks (chrome tier)
 * - GlassPanel: cards, rails, panels (surface tier)
 * - GlassOverlay: popovers, modals, tooltips (overlay tier + contrast scrim)
 *
 * Layering rule: glass applies to floating layers only, never the base
 * content canvas, so nested blur stacking does not occur. Overlay-on-chrome
 * stacking uses the existing zIndex scale from src/styles/tokens.ts
 * (overlay: 1000, modal: 10000); these surfaces set no z-index themselves.
 *
 * Quiet-surface rule: surfaces show data. Guidance belongs in UtilityTooltip
 * and EmptyState, not in persistent banners rendered on these surfaces.
 *
 * Accessibility is built in via glass.module.css: opaque fallbacks when
 * backdrop-filter is unsupported, reduced-motion overrides, and a
 * focus-visible ring class consumers inherit.
 */

type GlassSurfaceElement = 'div' | 'section' | 'header' | 'nav' | 'aside';

export interface GlassSurfaceProps {
  children: React.ReactNode;
  as?: GlassSurfaceElement;
  /** Reuses the existing radius scale from tokens.ts (one radius scale, no new one). */
  radius?: keyof typeof radiusScale;
  padding?: string;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
}

type GlassTierName = 'chrome' | 'surface' | 'overlay';

const TIER_CLASS: Record<GlassTierName, string> = {
  chrome: styles.chrome,
  surface: styles.surface,
  overlay: styles.overlay,
};

interface GlassBaseProps extends GlassSurfaceProps {
  tier: GlassTierName;
}

function GlassBase({
  tier,
  children,
  as: Tag = 'div',
  radius = '2xl',
  padding,
  className,
  style,
  'data-testid': testId,
}: GlassBaseProps): JSX.Element {
  const mergedClassName = [TIER_CLASS[tier], className].filter(Boolean).join(' ');
  const mergedStyle: React.CSSProperties = {
    borderRadius: radiusScale[radius],
    ...(padding !== undefined ? { padding } : {}),
    ...style,
  };
  if (tier === 'overlay') {
    return (
      <Tag
        className={mergedClassName}
        style={mergedStyle}
        data-testid={testId}
        data-glass-tier={tier}
      >
        <span aria-hidden className={styles.scrim} data-testid="glass-overlay-scrim" />
        <div className={styles.overlayContent}>{children}</div>
      </Tag>
    );
  }
  return (
    <Tag
      className={mergedClassName}
      style={mergedStyle}
      data-testid={testId}
      data-glass-tier={tier}
    >
      {children}
    </Tag>
  );
}

/** Surface tier: cards, rails, panels. */
export function GlassPanel(props: GlassSurfaceProps): JSX.Element {
  return <GlassBase tier="surface" {...props} />;
}

/** Chrome tier: nav, headers, docks. */
export function GlassChrome(props: GlassSurfaceProps): JSX.Element {
  return <GlassBase tier="chrome" {...props} />;
}

/** Overlay tier: popovers, modals, tooltips. Renders a contrast scrim layer. */
export function GlassOverlay(props: GlassSurfaceProps): JSX.Element {
  return <GlassBase tier="overlay" {...props} />;
}
