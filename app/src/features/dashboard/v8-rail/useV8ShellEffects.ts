import { useEffect, useState, type CSSProperties } from 'react';
import { DASHBOARD_PAGE_INSET } from '../v2/DashboardFrame';
import { useThemeOptional } from '@contexts/ThemeContext';
import { getPhilUiActionTargetTab, PHIL_UI_ACTION_EVENT } from '@features/phil';
import type { MlScene } from '@hooks/useMlScene';
import { isKnownStakeholderWorkspaceTab } from '@lib/dashboardTabs';
import { installDevLayerViewportGuard } from '@lib/devLayerViewportGuard';
import { clearFinancialsPhilSubTab } from '@lib/financialsPhilContextBridge';
import { trackEvent } from '@lib/monitoring';

const PHIL_HANDOFF_KEY = 'mindlight_phil_handoff';
const V8_CARD_GRID_TABS = new Set([
  'home',
  'financials',
  'grants',
  'donors',
  'programs',
  'events',
  'campaigns',
  'verification',
  'team',
  // Retired ids normalize to Home before the frame. If one still arrives, it
  // scrolls like Home rather than clipping the card page.
  'overview',
  'trail',
  'about',
  'impact',
]);

/**
 * Pages that fill the column and scroll inside themselves. The shell stays
 * overflow hidden only for these roots. Every other tab, including
 * `programs:workspace:<id>`, scrolls on the shell.
 */
export const V8_INNER_SCROLL_ROOTS = ['phil', 'team-chat'] as const;
type PhilUiActionArg = Parameters<typeof getPhilUiActionTargetTab>[0];

const nonEmptyText = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

export function resolveOrgLocation(nonprofit: unknown): string | null {
  if (!nonprofit || typeof nonprofit !== 'object') return null;
  const r = nonprofit as Record<string, unknown>;
  const loc =
    r.location && typeof r.location === 'object' ? (r.location as Record<string, unknown>) : null;
  const city = nonEmptyText(r.city) ?? nonEmptyText(loc?.city);
  const state = nonEmptyText(r.state) ?? nonEmptyText(loc?.state);
  return city && state ? `${city}, ${state}` : (city ?? state ?? nonEmptyText(r.location));
}

export function computeV8SurfaceStyle(activeTab: string): {
  overflowY: 'auto' | 'hidden';
  padding: number | string;
} {
  const root = String(activeTab).split(':')[0];
  if ((V8_INNER_SCROLL_ROOTS as readonly string[]).includes(root)) {
    return { overflowY: 'hidden', padding: 0 };
  }
  if (V8_CARD_GRID_TABS.has(root) || isKnownStakeholderWorkspaceTab(root)) {
    return { overflowY: 'auto', padding: 0 };
  }
  return { overflowY: 'auto', padding: DASHBOARD_PAGE_INSET };
}

export function useV8ShellEffects(p: {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isDemo: boolean;
  mlScene: MlScene;
  philManagePage?: boolean;
}) {
  const setThemeMode = useThemeOptional()?.setThemeMode;
  const { activeTab, setActiveTab, isDemo, mlScene, philManagePage } = p;

  useEffect(() => {
    installDevLayerViewportGuard();
    const onOpenPhil = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail || {};
      try {
        const prompt = nonEmptyText(detail.prompt);
        sessionStorage.setItem(
          PHIL_HANDOFF_KEY,
          JSON.stringify({
            openLatest: !prompt,
            modeKey: nonEmptyText(detail.modeKey),
            prompt,
            sourceContext:
              detail.sourceContext && typeof detail.sourceContext === 'object'
                ? (detail.sourceContext as Record<string, unknown>)
                : null,
            submitImmediately: Boolean(prompt) && detail.submitImmediately !== false,
          }),
        );
      } catch {
        /* ignore storage failures */
      }
      window.dispatchEvent(new CustomEvent('ml-open-phil-island'));
    };
    const onAction = (e: Event) => {
      const action = (e as CustomEvent<{ action?: PhilUiActionArg }>).detail?.action;
      if (action) setActiveTab(getPhilUiActionTargetTab(action));
    };
    window.addEventListener('open-phil', onOpenPhil);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onAction);
    return () => {
      window.removeEventListener('open-phil', onOpenPhil);
      window.removeEventListener(PHIL_UI_ACTION_EVENT, onAction);
    };
  }, [setActiveTab]);

  useEffect(() => {
    trackEvent('dashboard_activated', { is_demo: isDemo });
  }, [isDemo]);

  useEffect(() => {
    if (
      activeTab === 'discovery-map' ||
      activeTab.startsWith('discovery-map:') ||
      (philManagePage === true && activeTab === 'phil')
    )
      setActiveTab('home');
    else if (activeTab !== 'financials' && activeTab !== 'phil' && !activeTab.startsWith('phil:'))
      clearFinancialsPhilSubTab();
  }, [activeTab, philManagePage, setActiveTab]);

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', mlScene);
    setThemeMode?.(mlScene === 'evening' ? 'dark' : 'light');
    return () => {
      setThemeMode?.('light');
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, [mlScene, setThemeMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const syncScale = () => {
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      const rawRatio = Math.min(w / 1440, (h / 900) * 1.04);
      const scale = Number(clamp(1 + (rawRatio - 1) * 0.42, 0.88, 1.24).toFixed(3));
      const railScale = Number(
        (w <= 1440 ? scale : clamp(1 + ((w - 1440) / 1120) * 0.35, 1, 1.35)).toFixed(3),
      );
      const mobile = w < 768;
      const wideBonus = w > 1440 ? Math.round(((w - 1440) / 1120) * 28) : 0;
      const railW = mobile ? 0 : Math.round(clamp(200 * railScale + wideBonus, 188, 298));
      const railColW = mobile ? 0 : Math.round(clamp(56 * railScale, 48, 76));
      const gap = Math.round(clamp(14 * scale, 11, 20));
      const rowH =
        !mobile && h >= 660
          ? Math.round(
              clamp(
                Math.floor((h - Math.round(132 * scale) - Math.round(94 * scale) - 3 * gap) / 4),
                136,
                266,
              ),
            )
          : 164;
      const root = document.documentElement;
      root.style.setProperty('--ws-scale', String(scale));
      root.style.setProperty('--ws-rail-scale', String(railScale));
      root.style.setProperty('--ws-rail-w', `${railW}px`);
      root.style.setProperty('--ws-rail-collapsed-w', `${railColW}px`);
      root.style.setProperty('--ws-active-rail-w', `${railW}px`);
      root.style.setProperty('--ws-row-h', `${rowH}px`);
      root.style.setProperty('--ws-gap', `${gap}px`);
      root.style.setProperty('--ws-portal-std-w', `${Math.round(clamp(w * 0.3, 384, 680))}px`);
      root.style.setProperty('--ws-portal-wide-w', `${Math.round(clamp(w * 0.42, 500, 960))}px`);
      root.style.setProperty('--ws-foot-pad', `${Math.round(clamp(108 * scale, 96, 144))}px`);
      root.style.setProperty('--ws-phil-h', `${Math.round(clamp(60 * scale, 52, 74))}px`);
      root.style.setProperty('--ws-phil-btn', `${Math.round(clamp(42 * scale, 36, 52))}px`);
      root.style.setProperty('--ws-phil-bottom', `${Math.round(clamp(20 * scale, 14, 28))}px`);
    };
    syncScale();
    window.addEventListener('resize', syncScale);
    return () => window.removeEventListener('resize', syncScale);
  }, []);
}

export function useV8CustomAccent(activeTab: string, mlScene: MlScene): CSSProperties | null {
  const [customAccentStyle, setCustomAccentStyle] = useState<CSSProperties | null>(null);

  useEffect(() => {
    let dead = false;
    const syncAccent = () => {
      const raw =
        activeTab.split(':')[0] === 'programs' && typeof window !== 'undefined'
          ? window.localStorage.getItem('ml_active_custom_workspace_meta_v1')
          : null;
      let colorId: string | null = null;
      try {
        const parsed = raw ? (JSON.parse(raw) as { colorId?: unknown }) : null;
        colorId = typeof parsed?.colorId === 'string' ? parsed.colorId : null;
      } catch {
        colorId = null;
      }
      if (!colorId) {
        setCustomAccentStyle(null);
        return;
      }
      // eslint-disable-next-line no-restricted-syntax -- resolve custom workspace accent vars lazily out of eager shell chunk
      void import('@lib/workspaceVisualIdentity').then((mod) => {
        if (dead) return;
        const c = mod.workspaceColorById(colorId);
        const fill = mlScene === 'evening' ? c.eveningHex : c.morningHex;
        const ink = mlScene === 'evening' ? c.eveningHex : c.badgeHex;
        setCustomAccentStyle({
          '--ml-workspace-accent': fill,
          '--ml-workspace-accent-ink': ink,
        } as CSSProperties);
      });
    };
    syncAccent();
    window.addEventListener('ml-custom-workspace-meta-changed', syncAccent);
    window.addEventListener('ml-custom-workspace-changed', syncAccent);
    return () => {
      dead = true;
      window.removeEventListener('ml-custom-workspace-meta-changed', syncAccent);
      window.removeEventListener('ml-custom-workspace-changed', syncAccent);
    };
  }, [activeTab, mlScene]);

  return customAccentStyle;
}
