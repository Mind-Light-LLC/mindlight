import type { CSSProperties } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { CONNECTED_TOOLS_KEY, readRailConnectedTools } from '../v2/DashboardFrame/constants';

export const MORE_GROUP_ID = 'scene-rail-more';
export const PHONE_NAV_ID = 'scene-rail-phone-nav';
export const V8_PRIMARY_IDS = ['home', 'financials', 'grants', 'donors', 'programs'] as const;
export const RAIL_COLLAPSED_KEY = 'ml_v8_rail_collapsed_v1';
const ACTIVE_CUSTOM_WS_KEY = 'ml_active_custom_workspace_v1';
const CUSTOM_WS_EVENT = 'ml-custom-workspace-changed';

const CW_PALETTE: Readonly<Record<string, readonly [string, string, string]>> = {
  home: ['#52525b', '#d4d4d8', '#3f3f46'],
  finances: ['#22c55e', '#4ade80', '#15803d'],
  grants: ['#9b59b6', '#c084fc', '#7e22ce'],
  donors: ['#db2777', '#f472b6', '#be185d'],
  programs: ['#0d9488', '#2dd4bf', '#0f766e'],
  events: ['#f4703a', '#fb923c', '#c2410c'],
  campaigns: ['#2563eb', '#60a5fa', '#1d4ed8'],
  team: ['#6366f1', '#818cf8', '#4338ca'],
  'team-chat': ['#0891b2', '#22d3ee', '#0e7490'],
  verification: ['#0f766e', '#2dd4bf', '#0f766e'],
  cases: ['#2563eb', '#60a5fa', '#1d4ed8'],
  auditing: ['#9b59b6', '#c084fc', '#7e22ce'],
};

const HARBOR_CIVIC_ARTS_LOGO_DATA_URI =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='9' r='3' fill='%23f4703a'/><path d='M6 15v-5a6 6 0 0 1 12 0v5' stroke='%230f172a' stroke-width='2' stroke-linecap='round'/><path d='M5 18c2-1.2 4-1.2 6 0s4 1.2 6 0 2-1.2 3 0' stroke='%230d9488' stroke-width='2' stroke-linecap='round'/></svg>";

function nonEmptyLogoUrl(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function resolveOrgLogoUrl(
  nonprofit: unknown,
  fallbackLogoUrl?: string | null,
  orgName?: string | null,
): string | null {
  const np =
    nonprofit && typeof nonprofit === 'object' ? (nonprofit as Record<string, unknown>) : null;
  const direct =
    nonEmptyLogoUrl(fallbackLogoUrl) ??
    nonEmptyLogoUrl(np?.logo_url) ??
    nonEmptyLogoUrl(np?.logoUrl) ??
    nonEmptyLogoUrl(np?.logo);
  if (direct) return direct;
  const name = nonEmptyLogoUrl(orgName) ?? nonEmptyLogoUrl(np?.name) ?? '';
  return np?.id === 'harbor-civic-arts-youth' || name.toLowerCase().startsWith('harbor civic arts')
    ? HARBOR_CIVIC_ARTS_LOGO_DATA_URI
    : null;
}

const CW_ALIAS: Readonly<Record<string, string>> = {
  financials: 'finances',
  fiduciary: 'finances',
  'audit-review': 'auditing',
  packets: 'events',
  resolutions: 'verification',
  'fiduciary-log': 'auditing',
  rfps: 'grants',
  grantees: 'cases',
  drawdowns: 'finances',
  'compliance-standing': 'verification',
  'site-visits': 'events',
  'citation-trail': 'auditing',
  reports: 'auditing',
  giving: 'finances',
  volunteering: 'team',
  'impact-proof': 'auditing',
  vetting: 'verification',
  receipts: 'donors',
  channels: 'team-chat',
  'tax-receipts': 'finances',
  'impact-updates': 'programs',
  'wallet-pass': 'campaigns',
  pantry: 'programs',
  appointments: 'events',
  documents: 'verification',
  settings: 'home',
};

export function cwFor(id: string): string {
  if (id.startsWith('custom:')) return cwFor(id.split(':')[1] ?? '');
  const alias = CW_ALIAS[id];
  if (alias) return alias;
  return id in CW_PALETTE ? id : 'programs';
}

export function cwVars(cw: string, evening: boolean): CSSProperties {
  const [mAccent, eAccent, mBadge] = CW_PALETTE[cw] ?? CW_PALETTE.programs;
  return {
    '--v8r-accent': evening ? eAccent : mAccent,
    '--v8r-badge-bg': evening ? eAccent : mBadge,
    '--v8r-badge-ink': evening ? '#09090b' : '#ffffff',
  } as CSSProperties;
}

export function publishCustomWorkspace(value: { id: string; label: string } | null): void {
  try {
    if (value) window.localStorage.setItem(ACTIVE_CUSTOM_WS_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(ACTIVE_CUSTOM_WS_KEY);
    window.dispatchEvent(new CustomEvent(CUSTOM_WS_EVENT, { detail: value }));
  } catch {
    /* ignore storage errors */
  }
}

export function useV8RailCollapsed(): {
  collapsed: boolean;
  toggleCollapsed: () => void;
} {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(RAIL_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const applyCollapsed = useCallback((nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
    setCollapsed((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      try {
        if (next) window.localStorage.setItem(RAIL_COLLAPSED_KEY, '1');
        else window.localStorage.removeItem(RAIL_COLLAPSED_KEY);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const toggleCollapsed = useCallback(() => applyCollapsed((prev) => !prev), [applyCollapsed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'b') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      event.preventDefault();
      toggleCollapsed();
    };
    const onToggleEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ collapsed?: boolean }>).detail;
      if (typeof detail?.collapsed === 'boolean') applyCollapsed(detail.collapsed);
      else toggleCollapsed();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ml:v8-rail-toggle', onToggleEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ml:v8-rail-toggle', onToggleEvent);
    };
  }, [applyCollapsed, toggleCollapsed]);

  return { collapsed, toggleCollapsed };
}

export function useConnectedToolsList(): string[] {
  const [tools, setTools] = useState<string[]>(() => readRailConnectedTools());
  useEffect(() => {
    setTools(readRailConnectedTools());
    const onUpdated = (e: Event) => {
      const list = (e as CustomEvent<{ connectedTools?: unknown }>).detail?.connectedTools;
      setTools(
        Array.isArray(list)
          ? list.filter((x): x is string => typeof x === 'string')
          : readRailConnectedTools(),
      );
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === CONNECTED_TOOLS_KEY) setTools(readRailConnectedTools());
    };
    window.addEventListener('ml-connected-tools-updated', onUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('ml-connected-tools-updated', onUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return tools;
}
