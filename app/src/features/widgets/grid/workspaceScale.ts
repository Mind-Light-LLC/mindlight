/**
 * Viewport-driven proportional scaling for the V8 workspace shell, card grid,
 * stencil row-capacity math, Phil bottom bar, and docked Side Portal.
 *
 * Implements Option B (Hybrid Density + Scale):
 * - Chrome, typography, icons, buttons, sidebar, and Phil bar scale moderately
 *   (0.88x on compact laptops -> 1.00x at 1440x900 -> up to 1.24x on 27"/4K displays).
 * - Standard 4-row dashboards fit cleanly inside 100vh above the bottom Phil bar on
 *   desktop viewports without dead vertical void, while 5th/6th+ rows scroll smoothly
 *   below the fold at that exact row height.
 * - Ultrawide stages (>= 1580px grid width) unlock a 5th column and taller cards
 *   automatically reveal extra action rows via synchronized `stencilLayout` budgets.
 */
import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { GRID_GAP, GRID_ROW_HEIGHT } from './gridTypes';

const BASE_WIDTH = 1440;
const BASE_HEIGHT = 900;

export interface WorkspaceScaleMetrics {
  readonly active: boolean;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  /** Moderate chrome/text/control scale factor (0.88 .. 1.24). */
  readonly scale: number;
  /** Dedicated left-rail scale factor (0.89 .. 1.35) so the nav spine stays prominent on 27"/4K monitors. */
  readonly railScale: number;
  /** Expanded left rail width in pixels (0 below 768px drawer breakpoint). */
  readonly railWidth: number;
  /** Collapsed left rail width in pixels (0 below 768px drawer breakpoint). */
  readonly railCollapsedWidth: number;
  /** Grid row height in pixels, fitted so 4 rows + header + Phil bar fit 100vh on desktop. */
  readonly rowHeight: number;
  /** Grid cell gap in pixels. */
  readonly gap: number;
  /** Standard Side Portal width in pixels. */
  readonly sidePortalStandardWidth: number;
  /** Wide Side Portal width in pixels. */
  readonly sidePortalWideWidth: number;
  /** Bottom clearance padding so scrolled multi-row grids clear the Phil bar. */
  readonly footPadding: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export function computeWorkspaceScale(
  viewportWidth = BASE_WIDTH,
  viewportHeight = BASE_HEIGHT,
): WorkspaceScaleMetrics {
  const w = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : BASE_WIDTH;
  const h = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : BASE_HEIGHT;

  const widthRatio = w / BASE_WIDTH;
  const heightRatio = h / BASE_HEIGHT;
  const rawRatio = Math.min(widthRatio, heightRatio * 1.04);
  const scale = Number(clamp(1 + (rawRatio - 1) * 0.42, 0.88, 1.24).toFixed(3));
  const railScale = Number(
    (w <= BASE_WIDTH ? scale : clamp(1 + ((w - BASE_WIDTH) / 1120) * 0.35, 1, 1.35)).toFixed(3),
  );

  const isMobileDrawer = w < 768;
  const wideRailBonus = w > BASE_WIDTH ? Math.round(((w - BASE_WIDTH) / 1120) * 28) : 0;
  const railWidth = isMobileDrawer
    ? 0
    : Math.round(clamp(200 * railScale + wideRailBonus, 188, 298));
  const railCollapsedWidth = isMobileDrawer ? 0 : Math.round(clamp(56 * railScale, 48, 76));
  const gap = Math.round(clamp(GRID_GAP * scale, 11, 20));

  let rowHeight = GRID_ROW_HEIGHT;
  if (!isMobileDrawer && h >= 660) {
    const headerAndBriefBudget = Math.round(132 * scale);
    const philBarAndFootBudget = Math.round(94 * scale);
    const availableForFourRows = h - headerAndBriefBudget - philBarAndFootBudget - 3 * gap;
    rowHeight = Math.round(clamp(Math.floor(availableForFourRows / 4), 136, 266));
  } else if (isMobileDrawer) {
    rowHeight = 164;
  }

  const sidePortalStandardWidth = Math.round(clamp(w * 0.3, 384, 680));
  const sidePortalWideWidth = Math.round(clamp(w * 0.42, 500, 960));
  const footPadding = Math.round(clamp(108 * scale, 96, 144));

  return {
    active: true,
    viewportWidth: w,
    viewportHeight: h,
    scale,
    railScale,
    railWidth,
    railCollapsedWidth,
    rowHeight,
    gap,
    sidePortalStandardWidth,
    sidePortalWideWidth,
    footPadding,
  };
}

export const INACTIVE_WORKSPACE_SCALE: WorkspaceScaleMetrics = {
  active: false,
  viewportWidth: BASE_WIDTH,
  viewportHeight: BASE_HEIGHT,
  scale: 1,
  railScale: 1,
  railWidth: 200,
  railCollapsedWidth: 56,
  rowHeight: GRID_ROW_HEIGHT,
  gap: GRID_GAP,
  sidePortalStandardWidth: 540,
  sidePortalWideWidth: 760,
  footPadding: 108,
};

export function workspaceScaleCssVars(metrics: WorkspaceScaleMetrics): CSSProperties {
  const philHeight = Math.round(clamp(60 * metrics.scale, 52, 74));
  const philButton = Math.round(clamp(42 * metrics.scale, 36, 52));
  const philBottom = Math.round(clamp(20 * metrics.scale, 14, 28));
  return {
    '--ws-scale': String(metrics.scale),
    '--ws-rail-scale': String(metrics.railScale),
    '--ws-rail-w': `${metrics.railWidth}px`,
    '--ws-rail-collapsed-w': `${metrics.railCollapsedWidth}px`,
    '--ws-active-rail-w': `${metrics.railWidth}px`,
    '--ws-row-h': `${metrics.rowHeight}px`,
    '--ws-gap': `${metrics.gap}px`,
    '--ws-portal-std-w': `${metrics.sidePortalStandardWidth}px`,
    '--ws-portal-wide-w': `${metrics.sidePortalWideWidth}px`,
    '--ws-foot-pad': `${metrics.footPadding}px`,
    '--ws-phil-h': `${philHeight}px`,
    '--ws-phil-btn': `${philButton}px`,
    '--ws-phil-bottom': `${philBottom}px`,
  } as CSSProperties;
}

function isV8ShellPresent(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.querySelector('[data-v8-shell="true"]:not([data-embedded-preview="true"])') !== null
  );
}

function readWindowScale(): WorkspaceScaleMetrics {
  if (typeof window === 'undefined' || !isV8ShellPresent()) return INACTIVE_WORKSPACE_SCALE;
  return computeWorkspaceScale(window.innerWidth, window.innerHeight);
}

export function useWorkspaceScale(): WorkspaceScaleMetrics {
  const [metrics, setMetrics] = useState<WorkspaceScaleMetrics>(readWindowScale);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => {
      const next = readWindowScale();
      setMetrics((prev) =>
        prev.active === next.active &&
        prev.viewportWidth === next.viewportWidth &&
        prev.viewportHeight === next.viewportHeight
          ? prev
          : next,
      );
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return metrics;
}
