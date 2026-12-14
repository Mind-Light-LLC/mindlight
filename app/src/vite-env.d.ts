/// <reference types="vite/client" />

/** Google Maps Places script attaches this; keep loose for SDK drift. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MindLightGoogleMaps = { maps?: any };

declare global {
  interface ImportMetaEnv {
    readonly VITE_PUBLIC_GIVING_ENABLED?: string;
    readonly VITE_PUBLIC_GIVING_SITE_ORIGIN?: string;
    /** When "true", discovery map loads `public_map_items` (with fallback to the nonprofit list). */
    readonly VITE_PUBLIC_MAP_FEED_V1?: string;
    /** When "true", map nonprofit feed includes orgs outside US geographic bounds. */
    readonly VITE_MAP_WORLDWIDE_NONPROFITS?: string;
    /** The git sha this build was made from (vite.config.js define); Sentry's release. */
    readonly VITE_ML_RELEASE?: string;
    /** `aws` or `local`: where this build was made (vite.config.js define). */
    readonly VITE_ML_BUILT_ON?: string;
  }

  interface Window {
    google?: MindLightGoogleMaps;
    showSaveFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle>;
    gtag?: (...args: unknown[]) => void;
  }

  /** Chrome-only heap stats (optional in standard lib). */
  interface Performance {
    memory?: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
      jsHeapSizeLimit: number;
    };
  }
}

declare module '*.json' {
  const value: Record<string, unknown>;
  export default value;
}

export {};
