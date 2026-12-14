/**
 * @module ThemeContext
 *
 * Light/dark mode + optional UI skin. Persists in localStorage (`theme`, `themeSkin`).
 * Sets `data-theme` and `data-skin` on the document root for CSS contracts.
 *
 * ## Hook: useTheme()
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_THEME_KEY = 'theme';
const STORAGE_SKIN_KEY = 'themeSkin';

export type ThemeMode = 'light' | 'dark';

/** Surface treatment layered on top of light/dark (Phil shell / dashboard chrome). */
export type ThemeSkin = 'default' | 'glass';

export type ThemeContextValue = {
  themeMode: ThemeMode;
  themeSkin: ThemeSkin;
  setThemeMode: (mode: ThemeMode) => void;
  setThemeSkin: (skin: ThemeSkin) => void;
  toggleThemeMode: () => void;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function parseStoredTheme(raw: string | null): ThemeMode | null {
  if (raw === 'light' || raw === 'dark') return raw;
  return null;
}

function parseStoredSkin(raw: string | null): ThemeSkin | null {
  if (raw === 'default' || raw === 'glass') return raw;
  return null;
}

function readInitialMode(): ThemeMode {
  try {
    const saved = parseStoredTheme(localStorage.getItem(STORAGE_THEME_KEY));
    if (saved) return saved;
  } catch {
    /* ignore */
  }
  /** Default keeps Phil / marketing surfaces light unless user explicitly chose dark. */
  return 'light';
}

function readInitialSkin(): ThemeSkin {
  try {
    const saved = parseStoredSkin(localStorage.getItem(STORAGE_SKIN_KEY));
    if (saved) return saved;
  } catch {
    /* ignore */
  }
  return 'default';
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialMode);
  const [themeSkin, setThemeSkinState] = useState<ThemeSkin>(readInitialSkin);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.setAttribute('data-skin', themeSkin);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, themeMode);
      localStorage.setItem(STORAGE_SKIN_KEY, themeSkin);
    } catch {
      /* ignore */
    }
  }, [themeMode, themeSkin]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
  }, []);

  const setThemeSkin = useCallback((skin: ThemeSkin) => {
    setThemeSkinState(skin);
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo(
    (): ThemeContextValue => ({
      themeMode,
      themeSkin,
      setThemeMode,
      setThemeSkin,
      toggleThemeMode,
    }),
    [themeMode, themeSkin, setThemeMode, setThemeSkin, toggleThemeMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

/**
 * Non-throwing variant. Returns null outside a provider, for consumers that want
 * to align the theme when one exists but must not hard-require it (DashboardFrame
 * is rendered bare in several tests).
 */
export const useThemeOptional = (): ThemeContextValue | null => useContext(ThemeContext) ?? null;

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
