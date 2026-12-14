/**
 * Which device profile the workspace uses.
 *
 * A phone or tablet in portrait, and a phone whose window is under 481px,
 * keeps the mobile profile (the laptop gate). A desktop browser does not,
 * even when the window is dragged that narrow.
 */

export interface DeviceProfile {
  id: 'mobile' | 'tablet' | 'desktop' | 'ultrawide';
  name: string;
  maxWidth?: number;
  minWidth?: number;
  columns: number;
  showSidebar: boolean | string;
  compactCards: boolean;
  showFilterBar: string;
  markerSize: number;
  showReelWidget: boolean | string;
  navStyle: string;
  heroScale: number;
  mapControlsPosition: string;
  touchOptimized: boolean;
  fontSize: { base: number; heading: number };
}

export const DEVICE_PROFILES = {
  mobile: {
    id: 'mobile' as const,
    name: 'Mobile',
    maxWidth: 480,
    columns: 1,
    showSidebar: false,
    compactCards: true,
    showFilterBar: 'bottom-sheet',
    markerSize: 36,
    showReelWidget: false,
    navStyle: 'hamburger-only',
    heroScale: 0.7,
    mapControlsPosition: 'bottom-right',
    touchOptimized: true,
    fontSize: { base: 14, heading: 24 },
  },
  tablet: {
    id: 'tablet' as const,
    name: 'Tablet',
    maxWidth: 1024,
    columns: 2,
    showSidebar: 'collapsed',
    compactCards: false,
    showFilterBar: 'collapsed-left',
    markerSize: 42,
    showReelWidget: 'mini',
    navStyle: 'hybrid',
    heroScale: 0.85,
    mapControlsPosition: 'bottom-right',
    touchOptimized: true,
    fontSize: { base: 15, heading: 28 },
  },
  desktop: {
    id: 'desktop' as const,
    name: 'Desktop',
    minWidth: 1025,
    columns: 3,
    showSidebar: true,
    compactCards: false,
    showFilterBar: 'expanded-left',
    markerSize: 48,
    showReelWidget: true,
    navStyle: 'full',
    heroScale: 1,
    mapControlsPosition: 'bottom-right',
    touchOptimized: false,
    fontSize: { base: 16, heading: 32 },
  },
  ultrawide: {
    id: 'ultrawide' as const,
    name: 'Ultrawide',
    minWidth: 1920,
    columns: 4,
    showSidebar: true,
    compactCards: false,
    showFilterBar: 'expanded-left',
    markerSize: 52,
    showReelWidget: true,
    navStyle: 'full',
    heroScale: 1.1,
    mapControlsPosition: 'bottom-right',
    touchOptimized: false,
    fontSize: { base: 16, heading: 36 },
  },
} as const satisfies Record<DeviceProfile['id'], DeviceProfile>;

const NARROW_PHONE_PX = 481;

export function selectDeviceProfile(
  viewport: { width: number; isPortrait: boolean },
  capabilities: { isMobileDevice: boolean },
): DeviceProfile {
  const { width } = viewport;
  if (capabilities.isMobileDevice && (width < NARROW_PHONE_PX || viewport.isPortrait)) {
    return DEVICE_PROFILES.mobile;
  }
  if (width >= 1920) return DEVICE_PROFILES.ultrawide;
  if (width >= 1025) return DEVICE_PROFILES.desktop;
  return DEVICE_PROFILES.tablet;
}
