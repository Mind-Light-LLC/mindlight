/**
 * DEVICE CONTEXT - Adaptive UI Intelligence Layer
 *
 * Phase 1: Enhanced device detection with capability profiling
 * Phase 2: Component-level adaptation manifests
 * Phase 3: optional spatial layout adaptation (Gemini) for edge viewports
 *
 * This module provides real-time device awareness to all components,
 * enabling "fly on the fly" UI adaptation across devices.
 */

import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { DEVICE_PROFILES, selectDeviceProfile, type DeviceProfile } from './deviceProfile';

interface DeviceCapabilities {
  hasTouch: boolean;
  hasMouse: boolean;
  hasReducedMotion: boolean;
  hasHighContrast: boolean;
  pixelRatio: number;
  isRetina: boolean;
  connectionType: string;
  isSlowConnection: boolean;
  isMobileDevice: boolean;
  isStandalone: boolean;
  supportsHover: boolean;
}

interface ViewportMetrics {
  width: number;
  height: number;
  aspectRatio: number;
  orientation: string;
  isLandscape: boolean;
  isPortrait: boolean;
}

interface SpacingScale {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
}

export interface DeviceContextValue {
  viewport: ViewportMetrics;
  capabilities: DeviceCapabilities;
  profile: DeviceProfile;
  isTransitioning: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isUltrawide: boolean;
  isCompact: boolean;
  isTouchPrimary: boolean;
  shouldReduceMotion: boolean;
  shouldOptimizePerformance: boolean;
  showMobileNav: boolean;
  showHybridNav: boolean;
  spacing: SpacingScale;
  profiles: Record<string, DeviceProfile>;
  getAdaptiveValue: <T>(mobileVal: T, tabletVal?: T, desktopVal?: T) => T | undefined;
  cssVars: Record<string, string | number>;
}

const DeviceContext = createContext<DeviceContextValue | null>(null);

// Orientation types
const ORIENTATIONS = {
  portrait: 'portrait',
  landscape: 'landscape',
  square: 'square',
};

const getViewportDensity = (viewport, capabilities) => {
  if (capabilities.isMobileDevice || viewport.width < 768) {
    return 'comfortable';
  }

  if (viewport.height <= 780) return 'tight';
  if (viewport.height <= 920) return 'compact';
  return 'comfortable';
};

/**
 * Detect device capabilities beyond just viewport size
 */
const detectCapabilities = () => {
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const hasMouse = window.matchMedia('(hover: hover)').matches;
  const hasReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasHighContrast = window.matchMedia('(prefers-contrast: high)').matches;
  const pixelRatio = window.devicePixelRatio || 1;
  const connection: { effectiveType?: string } =
    (navigator as Navigator & { connection?: { effectiveType?: string } }).connection || {};

  return {
    hasTouch,
    hasMouse,
    hasReducedMotion,
    hasHighContrast,
    pixelRatio,
    isRetina: pixelRatio >= 2,
    connectionType: connection.effectiveType || 'unknown',
    isSlowConnection: ['slow-2g', '2g'].includes(connection.effectiveType),
    isMobileDevice: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    ),
    isStandalone: window.matchMedia('(display-mode: standalone)').matches,
    supportsHover: hasMouse && !hasTouch,
  };
};

/**
 * Calculate viewport metrics
 */
const getViewportMetrics = () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const aspectRatio = width / height;

  let orientation = ORIENTATIONS.landscape;
  if (aspectRatio < 0.9) orientation = ORIENTATIONS.portrait;
  else if (aspectRatio <= 1.1) orientation = ORIENTATIONS.square;

  return {
    width,
    height,
    aspectRatio,
    orientation,
    isLandscape: orientation === ORIENTATIONS.landscape,
    isPortrait: orientation === ORIENTATIONS.portrait,
  };
};

const getDeviceProfile = (viewport, capabilities) => selectDeviceProfile(viewport, capabilities);

/**
 * Custom hook for device context
 */
export const useDevice = (): DeviceContextValue => {
  const context = useContext(DeviceContext);
  if (!context) {
    throw new Error('useDevice must be used within a DeviceProvider');
  }
  return context;
};

/**
 * Device Provider Component
 */
export const DeviceProvider = ({ children }) => {
  const [viewport, setViewport] = useState(getViewportMetrics);
  const [capabilities, setCapabilities] = useState(detectCapabilities);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Debounced resize handler
  useEffect(() => {
    let timeoutId = null;
    let previousProfile = null;

    const handleResize = () => {
      const newViewport = getViewportMetrics();
      const newProfile = getDeviceProfile(newViewport, capabilities);

      // Detect profile change for transition animation
      if (previousProfile && previousProfile.id !== newProfile.id) {
        setIsTransitioning(true);
        setTimeout(() => setIsTransitioning(false), 300);
      }
      previousProfile = newProfile;

      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setViewport(newViewport);
      }, 100);
    };

    // Initial detection. Reads live metrics rather than the `viewport` state so this
    // listener subscription does not have to tear down and re-attach on every resize
    // just to seed a starting profile.
    previousProfile = getDeviceProfile(getViewportMetrics(), capabilities);

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      clearTimeout(timeoutId);
    };
  }, [capabilities]);

  // Re-evaluate capabilities on visibility change (e.g., device rotation)
  // Only update state if values actually changed to avoid unnecessary re-renders
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        const newCaps = detectCapabilities();
        setCapabilities((prev) => {
          // Shallow compare — only update if something changed
          const keys = Object.keys(newCaps);
          const changed = keys.some((k) => prev[k] !== newCaps[k]);
          return changed ? newCaps : prev;
        });

        const newViewport = getViewportMetrics();
        setViewport((prev) => {
          if (prev.width !== newViewport.width || prev.height !== newViewport.height) {
            return newViewport;
          }
          return prev;
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // getViewportDensity reads exactly these three primitives, so the effect takes them
  // directly. Passing the whole objects would force the dependency list to widen to
  // identities that change far more often than the density they resolve to.
  const { width: viewportWidth, height: viewportHeight } = viewport;
  const { isMobileDevice } = capabilities;

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const density = getViewportDensity(
      { width: viewportWidth, height: viewportHeight },
      { isMobileDevice },
    );
    document.documentElement.dataset.viewportDensity = density;
  }, [viewportWidth, viewportHeight, isMobileDevice]);

  // Derived profile from current state
  const profile = useMemo(() => getDeviceProfile(viewport, capabilities), [viewport, capabilities]);

  // Computed convenience flags
  const deviceFlags = useMemo(
    () => ({
      isMobile: profile.id === 'mobile',
      isTablet: profile.id === 'tablet',
      isDesktop: profile.id === 'desktop' || profile.id === 'ultrawide',
      isUltrawide: profile.id === 'ultrawide',
      isCompact: profile.id === 'mobile' || profile.id === 'tablet',
      isTouchPrimary: capabilities.hasTouch && !capabilities.hasMouse,
      shouldReduceMotion: capabilities.hasReducedMotion,
      shouldOptimizePerformance: capabilities.isSlowConnection,
      showMobileNav: profile.navStyle === 'hamburger-only',
      showHybridNav: profile.navStyle === 'hybrid',
    }),
    [profile, capabilities],
  );

  // Adaptive spacing system
  const spacing = useMemo(
    () => ({
      xs: profile.id === 'mobile' ? 4 : 6,
      sm: profile.id === 'mobile' ? 8 : 12,
      md: profile.id === 'mobile' ? 12 : 16,
      lg: profile.id === 'mobile' ? 16 : 24,
      xl: profile.id === 'mobile' ? 24 : 32,
      xxl: profile.id === 'mobile' ? 32 : 48,
    }),
    [profile],
  );

  const value = useMemo(
    () => ({
      // Core state
      viewport,
      capabilities,
      profile,
      isTransitioning,

      // Convenience flags
      ...deviceFlags,

      // Adaptive values
      spacing,
      profiles: DEVICE_PROFILES,

      // Utility functions
      getAdaptiveValue: (mobileVal, tabletVal, desktopVal) => {
        if (profile.id === 'mobile') return mobileVal;
        if (profile.id === 'tablet') return tabletVal ?? desktopVal;
        return desktopVal;
      },

      // CSS variable injection
      cssVars: {
        '--adaptive-columns': profile.columns,
        '--adaptive-sidebar-width': profile.showSidebar ? '320px' : '0px',
        '--adaptive-marker-size': `${profile.markerSize}px`,
        '--adaptive-hero-scale': profile.heroScale,
        '--adaptive-font-base': `${profile.fontSize.base}px`,
        '--adaptive-font-heading': `${profile.fontSize.heading}px`,
        '--adaptive-spacing-xs': `${spacing.xs}px`,
        '--adaptive-spacing-sm': `${spacing.sm}px`,
        '--adaptive-spacing-md': `${spacing.md}px`,
        '--adaptive-spacing-lg': `${spacing.lg}px`,
      },
    }),
    [viewport, capabilities, profile, isTransitioning, deviceFlags, spacing],
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
};
