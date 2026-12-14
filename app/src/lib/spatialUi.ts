/**
 * Spatial UI - map/dashboard layout registry and adaptation helpers
 *
 * - Reserved on-screen zones (map chrome, nav, search)
 * - Per-component manifests by device profile
 * - `validateLayout` - 2D collision check against reserved zones
 * - `requestSpatialLayoutAdaptation` - optional sovereign AI pass for edge-case viewports
 *
 * (Formerly the "SARAH" / spatial agent naming; this module is plain product code.)
 */

import { fetchAiProxyJson } from './aiProxyHeaders';

// Base reserved zones (spatial positioning)
const RESERVED_ZONES = {
  side_menu_tabs: {
    id: 'side_menu_tabs',
    name: 'Command & Filter Tabs',
    x: 0,
    y: 80,
    width: 32,
    height: 120,
    anchor: 'top-left',
  },
  navigation_cluster: {
    id: 'navigation_cluster',
    name: 'Mapbox Navigation Controls',
    right: 0,
    bottom: 0,
    width: 50,
    height: 160,
    anchor: 'bottom-right',
  },
  branding_pill: {
    id: 'branding_pill',
    name: 'Mind Light Branding Footer',
    centerX: true,
    bottom: 20,
    width: 400,
    height: 40,
    anchor: 'bottom-center',
  },
  top_nav: {
    id: 'top_nav',
    name: 'Top Navigation Bar',
    top: 0,
    left: 0,
    width: '100%',
    height: 95,
    anchor: 'top-center',
  },
  search_hub: {
    id: 'search_hub',
    name: 'Semantic Search Hub',
    centerX: true,
    top: 80,
    width: 1000,
    height: 120,
    anchor: 'top-center',
  },
};

// Device-adaptive zone overrides
const DEVICE_ZONE_OVERRIDES = {
  mobile: {
    side_menu_tabs: { hidden: true },
    branding_pill: { width: 280, bottom: 80 },
    navigation_cluster: { bottom: 80 },
  },
  tablet: {
    side_menu_tabs: { width: 48 },
    branding_pill: { width: 320 },
  },
};

/**
 * Component Adaptation Manifests: how each component adapts per device profile.
 */
const COMPONENT_MANIFESTS = {
  MapFilterBar: {
    mobile: {
      display: 'bottom-sheet',
      collapsed: true,
      showLabels: false,
      iconSize: 20,
      maxVisibleCategories: 4,
      showRevenueFilter: false,
      animation: 'slide-up',
    },
    tablet: {
      display: 'collapsed-sidebar',
      collapsed: true,
      showLabels: true,
      iconSize: 22,
      maxVisibleCategories: 6,
      showRevenueFilter: true,
      animation: 'slide-in',
    },
    desktop: {
      display: 'expanded-sidebar',
      collapsed: false,
      showLabels: true,
      iconSize: 24,
      maxVisibleCategories: 'all',
      showRevenueFilter: true,
      animation: 'fade',
    },
  },
  Navbar: {
    mobile: {
      showLinks: false,
      showHamburger: true,
      logoSize: 120,
      showThemeToggle: 'in-menu',
      padding: '0.75rem 1rem',
    },
    tablet: {
      showLinks: 'condensed',
      showHamburger: true,
      logoSize: 160,
      showThemeToggle: true,
      padding: '1rem 1.5rem',
    },
    desktop: {
      showLinks: true,
      showHamburger: false,
      logoSize: 200,
      showThemeToggle: true,
      padding: '1.5rem 3rem',
    },
  },
  NonprofitCard: {
    mobile: {
      imageSize: 60,
      showDescription: false,
      showTags: 2,
      showMetrics: 'minimal',
      layout: 'horizontal-compact',
    },
    tablet: {
      imageSize: 80,
      showDescription: 'truncated',
      showTags: 3,
      showMetrics: 'standard',
      layout: 'horizontal',
    },
    desktop: {
      imageSize: 100,
      showDescription: true,
      showTags: 5,
      showMetrics: 'full',
      layout: 'vertical',
    },
  },
  HeroIntro: {
    mobile: {
      logoScale: 0.6,
      showTagline: true,
      taglineFontSize: '0.85rem',
      buttonSize: 'compact',
      verticalPadding: '3rem',
    },
    tablet: {
      logoScale: 0.8,
      showTagline: true,
      taglineFontSize: '1rem',
      buttonSize: 'medium',
      verticalPadding: '4rem',
    },
    desktop: {
      logoScale: 1,
      showTagline: true,
      taglineFontSize: '1.1rem',
      buttonSize: 'large',
      verticalPadding: '5rem',
    },
  },
  ReelWidget: {
    mobile: { show: false },
    tablet: {
      show: true,
      size: { width: 150, height: 90 },
      position: 'bottom-center',
    },
    desktop: {
      show: true,
      size: { width: 200, height: 120 },
      position: 'bottom-left',
    },
  },
  PersonalHub: {
    mobile: {
      display: 'full-screen-overlay',
      defaultOpen: false,
      width: '100%',
      showOnMap: false,
    },
    tablet: {
      display: 'slide-panel',
      defaultOpen: false,
      width: 300,
      showOnMap: true,
    },
    desktop: {
      display: 'docked-sidebar',
      defaultOpen: true,
      width: 320,
      showOnMap: true,
    },
  },
  MapMarkers: {
    mobile: {
      baseSize: 40,
      hoverScale: 1.1,
      showLabelsOnHover: false,
      clusterThreshold: 30,
      showDiscoveryTags: false,
    },
    tablet: {
      baseSize: 48,
      hoverScale: 1.15,
      showLabelsOnHover: true,
      clusterThreshold: 40,
      showDiscoveryTags: 'on-tap',
    },
    desktop: {
      baseSize: 56,
      hoverScale: 1.2,
      showLabelsOnHover: true,
      clusterThreshold: 50,
      showDiscoveryTags: true,
    },
  },
};

type SpatialLayoutDecision = {
  useStandard?: boolean;
  adaptations?: Record<string, Record<string, unknown>>;
};

const adaptationCache = new Map<string, { decision: SpatialLayoutDecision; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export const getComponentManifest = (componentName: string, deviceProfile: string) => {
  const manifest = COMPONENT_MANIFESTS[componentName as keyof typeof COMPONENT_MANIFESTS];
  if (!manifest) return null;
  return manifest[deviceProfile as keyof typeof manifest] || manifest.desktop;
};

export const getAllManifests = (deviceProfile: string) => {
  const result: Record<string, unknown> = {};
  for (const [component, manifest] of Object.entries(COMPONENT_MANIFESTS)) {
    result[component] = manifest[deviceProfile as keyof typeof manifest] || manifest.desktop;
  }
  return result;
};

type SpatialBoxSpec = {
  width?: number | string;
  height?: number | string;
  anchor?: string;
  right?: number;
  bottom?: number;
  x?: number;
  y?: number;
  left?: number;
  top?: number;
  hidden?: boolean;
};

export const validateLayout = (element: SpatialBoxSpec, deviceProfile = 'desktop') => {
  const VIEWPORT =
    deviceProfile === 'mobile'
      ? { w: 390, h: 844 }
      : deviceProfile === 'tablet'
        ? { w: 768, h: 1024 }
        : { w: 1920, h: 1080 };

  const getBox = (e: SpatialBoxSpec, overrides: SpatialBoxSpec = {}) => {
    const merged = { ...e, ...overrides };
    let x1 = 0;
    let y1 = 0;
    const w = typeof merged.width === 'string' ? VIEWPORT.w : (merged.width ?? 0);
    const h = typeof merged.height === 'string' ? VIEWPORT.h : (merged.height ?? 0);

    if (merged.anchor === 'bottom-right') {
      x1 = VIEWPORT.w - (merged.right ?? 0) - w;
      y1 = VIEWPORT.h - (merged.bottom ?? 0) - h;
    } else if (merged.anchor === 'top-left') {
      x1 = merged.x || 0;
      y1 = merged.y || 0;
    } else if (merged.anchor === 'bottom-center') {
      x1 = VIEWPORT.w / 2 - w / 2;
      y1 = VIEWPORT.h - (merged.bottom ?? 0) - h;
    } else {
      x1 = merged.left || 0;
      y1 = merged.top || 0;
    }

    return { x1, y1, x2: x1 + w, y2: y1 + h };
  };

  const target = getBox(element);
  const overrides =
    (DEVICE_ZONE_OVERRIDES as Record<string, Record<string, SpatialBoxSpec> | undefined>)[
      deviceProfile
    ] || {};

  for (const key in RESERVED_ZONES) {
    const zoneOverride = overrides[key] || {};
    if (zoneOverride.hidden) continue;

    const zoneDef = RESERVED_ZONES[key as keyof typeof RESERVED_ZONES];
    const zone = getBox(zoneDef, zoneOverride);

    if (target.x1 < zone.x2 && target.x2 > zone.x1 && target.y1 < zone.y2 && target.y2 > zone.y1) {
      return {
        safe: false,
        reason: `Collision detected with ${zoneDef.name}`,
        suggestOffset: {
          x: zone.x2 - target.x1 + 10,
          y: zone.y2 - target.y1 + 10,
        },
        deviceProfile,
      };
    }
  }

  return { safe: true, reason: 'Clear of reserved UI zones', deviceProfile };
};

type SpatialAdaptationContext = {
  viewport: { width: number; height: number; orientation: string };
  capabilities: { isMobileDevice?: boolean; hasTouch?: boolean; connectionType?: string };
  currentPage?: string;
  activeComponents?: unknown[];
};

/**
 * Optional: ask the sovereign `/api/ai` proxy for layout hints on unusual viewports.
 */
export const requestSpatialLayoutAdaptation = async (
  context: SpatialAdaptationContext,
): Promise<SpatialLayoutDecision | null> => {
  const cacheKey = JSON.stringify(context);
  const cached = adaptationCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.decision;
  }

  const prompt = `You are the Spatial UI system for the Mind Light platform (layout and responsive behavior, not a separate chat persona).

Given the following device context:
- Viewport: ${context.viewport.width}x${context.viewport.height}px
- Orientation: ${context.viewport.orientation}
- Device Type: ${context.capabilities.isMobileDevice ? 'Mobile' : 'Desktop/Laptop'}
- Has Touch: ${context.capabilities.hasTouch}
- Connection: ${context.capabilities.connectionType}
- Current Page: ${context.currentPage || 'map'}
- Components in view: ${JSON.stringify(context.activeComponents || [])}

Determine the optimal UI layout. Return a JSON object with component visibility and styling decisions.

IMPORTANT: Only deviate from standard breakpoint behavior if this device/viewport combination is unusual (e.g., a phone in landscape, a very narrow desktop window, etc.)

If the device fits standard patterns, return: { "useStandard": true }

Otherwise, return adaptations like:
{
    "useStandard": false,
    "adaptations": {
        "MapFilterBar": { "display": "bottom-sheet", "collapsed": true },
        "Navbar": { "showLinks": false },
        "ReelWidget": { "show": false },
        "reasoning": "Phone in landscape mode with limited vertical space..."
    }
}`;

  try {
    const response = await fetchAiProxyJson({
      action: 'generateContent',
      payload: {
        tier: 'LOW_LATENCY',
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      },
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const decision = JSON.parse(rawText) as SpatialLayoutDecision;

    adaptationCache.set(cacheKey, { decision, timestamp: Date.now() });
    return decision;
  } catch (error) {
    console.error('Spatial UI adaptation error:', error);
    return null;
  }
};

export const breakpoints = {
  mobile: 480,
  tablet: 1024,
  desktop: 1025,
  ultrawide: 1920,
};

export const mediaQuery = {
  mobile: `@media (max-width: ${breakpoints.mobile}px)`,
  tablet: `@media (min-width: ${breakpoints.mobile + 1}px) and (max-width: ${breakpoints.tablet}px)`,
  desktop: `@media (min-width: ${breakpoints.desktop}px)`,
  touchDevice: `@media (hover: none) and (pointer: coarse)`,
  reducedMotion: `@media (prefers-reduced-motion: reduce)`,
};

export { RESERVED_ZONES, COMPONENT_MANIFESTS, DEVICE_ZONE_OVERRIDES };
