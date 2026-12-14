import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
/** Fallback when prefs provider is absent — keep aligned with `features/phil/layoutConstants`. */
const PHIL_MAIN_COLUMN_FALLBACK_PX = 720;

/** Expanded dashboard rail widths (collapsed rail stays fixed). */
export const SIDEBAR_EXPANDED_WIDTH_CYCLE = [260, 300, 340] as const;

/** Phil thread column max width (center chat strip). */
export const PHIL_CHAT_COLUMN_MAX_CYCLE = [720, 820, 960] as const;

const SIDEBAR_PRESET_KEY = 'mindlight_dashboard_sidebar_width_preset';
const SIDEBAR_EXPANDED_PX_KEY = 'mindlight_dashboard_sidebar_expanded_px';
const PHIL_COLUMN_PRESET_KEY = 'mindlight_phil_chat_column_preset';

const SIDEBAR_COLLAPSED_WIDTH_PX = 68;
const SIDEBAR_MIN_EXPANDED_PX = 240;
const SIDEBAR_MAX_EXPANDED_PX = 440;

const clampPresetIndex = (idx: number, len: number): number => {
  if (!Number.isFinite(idx) || idx < 0 || idx >= len) return Math.min(1, len - 1);
  return idx;
};

export function clampSidebarExpandedPx(px: number): number {
  return Math.min(SIDEBAR_MAX_EXPANDED_PX, Math.max(SIDEBAR_MIN_EXPANDED_PX, Math.round(px)));
}

const readSidebarPresetIndex = (): number => {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_PRESET_KEY);
    const n = raw != null ? parseInt(raw, 10) : Number.NaN;
    return clampPresetIndex(
      Number.isFinite(n) ? (n as number) : 1,
      SIDEBAR_EXPANDED_WIDTH_CYCLE.length,
    );
  } catch {
    return 1;
  }
};

const readInitialExpandedSidebarPx = (): number => {
  if (typeof window === 'undefined') return SIDEBAR_EXPANDED_WIDTH_CYCLE[1];
  try {
    const pxRaw = window.localStorage.getItem(SIDEBAR_EXPANDED_PX_KEY);
    const px = pxRaw != null ? parseInt(pxRaw, 10) : Number.NaN;
    if (Number.isFinite(px)) {
      return clampSidebarExpandedPx(px);
    }
    const legacyIdx = readSidebarPresetIndex();
    return SIDEBAR_EXPANDED_WIDTH_CYCLE[legacyIdx];
  } catch {
    return SIDEBAR_EXPANDED_WIDTH_CYCLE[1];
  }
};

/** Defaults to the 720px reading column (index 0); stored presets are respected until cycled. */
const readPhilColumnPresetIndex = (): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(PHIL_COLUMN_PRESET_KEY);
    const n = raw != null ? parseInt(raw, 10) : Number.NaN;
    if (!Number.isFinite(n) || n < 0 || n >= PHIL_CHAT_COLUMN_MAX_CYCLE.length) return 0;
    return n;
  } catch {
    return 0;
  }
};

export type DashboardChromePrefsContextValue = {
  sidebarCollapsedWidthPx: number;
  sidebarExpandedWidthPx: number;
  setSidebarExpandedWidthPx: (widthPx: number) => void;
  cycleSidebarWidth: () => void;
  philMainColumnMaxPx: number;
  cyclePhilChatColumnWidth: () => void;
  inV8Shell: boolean;
};

const DashboardChromePrefsContext = createContext<DashboardChromePrefsContextValue | null>(null);

export function DashboardChromePrefsProvider({
  children,
  inV8Shell = false,
}: {
  children: ReactNode;
  inV8Shell?: boolean;
}) {
  const [sidebarExpandedPx, setSidebarExpandedPxState] = useState(readInitialExpandedSidebarPx);
  const [philPresetIdx, setPhilPresetIdx] = useState(readPhilColumnPresetIndex);

  const sidebarExpandedWidthPx = sidebarExpandedPx;
  const philMainColumnMaxPx = PHIL_CHAT_COLUMN_MAX_CYCLE[philPresetIdx] as number;

  const persistSidebarWidth = useCallback((w: number) => {
    const clamped = clampSidebarExpandedPx(w);
    try {
      window.localStorage.setItem(SIDEBAR_EXPANDED_PX_KEY, String(clamped));
      let nearestIdx = 0;
      SIDEBAR_EXPANDED_WIDTH_CYCLE.forEach((preset, i) => {
        if (
          Math.abs(preset - clamped) < Math.abs(SIDEBAR_EXPANDED_WIDTH_CYCLE[nearestIdx] - clamped)
        ) {
          nearestIdx = i;
        }
      });
      window.localStorage.setItem(SIDEBAR_PRESET_KEY, String(nearestIdx));
    } catch {
      /* ignore */
    }
    return clamped;
  }, []);

  const setSidebarExpandedWidthPx = useCallback(
    (widthPx: number) => {
      setSidebarExpandedPxState(persistSidebarWidth(widthPx));
    },
    [persistSidebarWidth],
  );

  const cycleSidebarWidth = useCallback(() => {
    setSidebarExpandedPxState((current) => {
      const presets = [...SIDEBAR_EXPANDED_WIDTH_CYCLE];
      let nearestIdx = 0;
      for (let i = 1; i < presets.length; i++) {
        if (Math.abs(presets[i] - current) < Math.abs(presets[nearestIdx] - current)) {
          nearestIdx = i;
        }
      }
      const nextIdx = (nearestIdx + 1) % presets.length;
      const nextW = presets[nextIdx];
      return persistSidebarWidth(nextW);
    });
  }, [persistSidebarWidth]);

  const cyclePhilChatColumnWidth = useCallback(() => {
    setPhilPresetIdx((i) => {
      const next = (i + 1) % PHIL_CHAT_COLUMN_MAX_CYCLE.length;
      try {
        window.localStorage.setItem(PHIL_COLUMN_PRESET_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      sidebarCollapsedWidthPx: SIDEBAR_COLLAPSED_WIDTH_PX,
      sidebarExpandedWidthPx,
      setSidebarExpandedWidthPx,
      cycleSidebarWidth,
      philMainColumnMaxPx,
      cyclePhilChatColumnWidth,
      inV8Shell,
    }),
    [
      sidebarExpandedWidthPx,
      setSidebarExpandedWidthPx,
      cycleSidebarWidth,
      philMainColumnMaxPx,
      cyclePhilChatColumnWidth,
      inV8Shell,
    ],
  );

  return (
    <DashboardChromePrefsContext.Provider value={value}>
      {children}
    </DashboardChromePrefsContext.Provider>
  );
}

/** Phil chat column max width — falls back to default outside provider (see `PHIL_MAIN_COLUMN_FALLBACK_PX`). */
export function usePhilMainColumnMaxPx(): number {
  const ctx = useContext(DashboardChromePrefsContext);
  return ctx?.philMainColumnMaxPx ?? PHIL_MAIN_COLUMN_FALLBACK_PX;
}

export function useDashboardChromePrefs(): DashboardChromePrefsContextValue | null {
  return useContext(DashboardChromePrefsContext);
}

/** True when rendered inside V8DashboardFrame (which owns left-rail room navigation). */
export function useInV8DashboardFrame(): boolean {
  return useContext(DashboardChromePrefsContext)?.inV8Shell ?? false;
}
