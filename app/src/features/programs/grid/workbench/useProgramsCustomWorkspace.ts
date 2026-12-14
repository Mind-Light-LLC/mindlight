/**
 * Tracks the active custom workspace persisted in `localStorage` and synchronized via
 * `ml-custom-workspace-changed`, `ml-custom-workspace-meta-changed`, and cross-tab
 * `storage` events for `ProgramsCardPage`, plus initial placement seeding and 1-click
 * recommended card placement helpers.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { workspaceCardLayoutApi, type WorkspaceCardKey } from '@api';
import type { CardLayoutStore } from '@features/widgets';
import type { CustomWorkspaceStarterPlan } from './customWorkspaceStarterCards';

const CUSTOM_WORKSPACE_KEY = 'ml_active_custom_workspace_v1';
const CUSTOM_WORKSPACE_META_KEY = 'ml_active_custom_workspace_meta_v1';
const CUSTOM_WORKSPACE_EVENT = 'ml-custom-workspace-changed';
const CUSTOM_WORKSPACE_META_EVENT = 'ml-custom-workspace-meta-changed';

type LayoutRow = Awaited<ReturnType<CardLayoutStore['load']>>[number];

export interface CustomWorkspace {
  id: string;
  label: string;
  pageId?: string | null;
  iconId?: string | null;
  colorId?: string | null;
  orgKey?: string | null;
}

export function strProp(obj: unknown, key: string): string | null {
  if (!obj || typeof obj !== 'object') return null;
  const val = (obj as Record<string, unknown>)[key];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

export function readNonprofitMission(record: unknown): string | null {
  const parts = [
    strProp(record, 'mission_statement'),
    strProp(record, 'mission'),
    strProp(record, 'tagline'),
    strProp(record, 'description'),
    strProp(record, 'primary_beneficiaries'),
    strProp(record, 'service_area'),
  ].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(' ') : null;
}

function optTrimmed(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function parseCustomWorkspace(raw: unknown): CustomWorkspace | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const label = typeof rec.label === 'string' ? rec.label.trim() : '';
  if (!id || !label) return null;
  const out: CustomWorkspace = { id, label };
  const pageId = optTrimmed(rec.pageId);
  const iconId = optTrimmed(rec.iconId);
  const colorId = optTrimmed(rec.colorId);
  const orgKey = optTrimmed(rec.orgKey);
  if (pageId !== undefined) out.pageId = pageId;
  if (iconId !== undefined) out.iconId = iconId;
  if (colorId !== undefined) out.colorId = colorId;
  if (orgKey !== undefined) out.orgKey = orgKey;
  return out;
}

function enrichWithStoredMeta(base: CustomWorkspace | null): CustomWorkspace | null {
  if (!base || typeof window === 'undefined') return base;
  try {
    const rawMeta = window.localStorage.getItem(CUSTOM_WORKSPACE_META_KEY);
    if (!rawMeta) return base;
    const meta = parseCustomWorkspace(JSON.parse(rawMeta) as unknown);
    if (!meta || meta.id !== base.id) return base;
    return {
      ...base,
      label: meta.label || base.label,
      ...(meta.pageId !== undefined ? { pageId: meta.pageId } : {}),
      ...(meta.iconId !== undefined ? { iconId: meta.iconId } : {}),
      ...(meta.colorId !== undefined ? { colorId: meta.colorId } : {}),
      ...(meta.orgKey !== undefined ? { orgKey: meta.orgKey } : {}),
    };
  } catch {
    return base;
  }
}

function matchesOrg(
  ws: CustomWorkspace | null,
  nonprofitId?: string | null,
): CustomWorkspace | null {
  if (!ws) return null;
  const activeOrg = nonprofitId?.trim() || '';
  if (activeOrg && ws.orgKey && ws.orgKey !== activeOrg) return null;
  return ws;
}

export function readActiveCustomWorkspace(nonprofitId?: string | null): CustomWorkspace | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(CUSTOM_WORKSPACE_KEY);
    if (!stored) return null;
    return matchesOrg(
      enrichWithStoredMeta(parseCustomWorkspace(JSON.parse(stored) as unknown)),
      nonprofitId,
    );
  } catch {
    return null;
  }
}

export function useProgramsCustomWorkspace(nonprofitId?: string | null): CustomWorkspace | null {
  const [customWs, setCustomWs] = useState<CustomWorkspace | null>(() =>
    readActiveCustomWorkspace(nonprofitId),
  );
  useEffect(() => {
    setCustomWs(readActiveCustomWorkspace(nonprofitId));
    const onCustomChange = (event: Event) => {
      setCustomWs((prev) => {
        if (event instanceof CustomEvent) {
          const fromDetail = matchesOrg(
            enrichWithStoredMeta(parseCustomWorkspace(event.detail)),
            nonprofitId,
          );
          if (fromDetail) return fromDetail;
          const fromStorage = readActiveCustomWorkspace(nonprofitId);
          if (
            fromStorage &&
            (prev === null || fromStorage.id !== prev.id || fromStorage.label !== prev.label)
          ) {
            return fromStorage;
          }
          return null;
        }
        return readActiveCustomWorkspace(nonprofitId);
      });
    };
    const onMetaChange = () => setCustomWs(readActiveCustomWorkspace(nonprofitId));
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === CUSTOM_WORKSPACE_KEY ||
        event.key === CUSTOM_WORKSPACE_META_KEY
      ) {
        setCustomWs(readActiveCustomWorkspace(nonprofitId));
      }
    };
    window.addEventListener(CUSTOM_WORKSPACE_EVENT, onCustomChange);
    window.addEventListener(CUSTOM_WORKSPACE_META_EVENT, onMetaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CUSTOM_WORKSPACE_EVENT, onCustomChange);
      window.removeEventListener(CUSTOM_WORKSPACE_META_EVENT, onMetaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [nonprofitId]);
  return customWs;
}

export function useCustomWorkspaceLayoutTools({
  nonprofitId,
  customWs,
  customStore,
  starterPlan,
}: {
  nonprofitId: string;
  customWs: CustomWorkspace | null;
  customStore: CardLayoutStore;
  starterPlan: CustomWorkspaceStarterPlan | null;
}) {
  const [layoutRev, setLayoutRev] = useState(0);
  const seededPageIdsRef = useRef<Set<string>>(new Set());
  const customOrgKey = customWs ? `${nonprofitId}:${customWs.id}` : '';

  useEffect(() => {
    const pageId = customWs?.pageId?.trim() || '';
    if (!nonprofitId || !pageId || !starterPlan || starterPlan.seeds.length === 0) return undefined;
    if (seededPageIdsRef.current.has(pageId)) return undefined;
    seededPageIdsRef.current.add(pageId);
    let cancelled = false;
    void workspaceCardLayoutApi
      .load(nonprofitId, 'programs', pageId)
      .then((res) => {
        if (cancelled || !res.data || res.data.arranged) return undefined;
        const localPeek = customStore.peek?.({ orgKey: customOrgKey, page: 'programs' });
        const sourceKeys =
          localPeek && localPeek.some((r) => !r.removed)
            ? localPeek
                .filter((r) => !r.removed)
                .sort((a, b) => a.order - b.order)
                .map((r) => ({
                  key: r.key as WorkspaceCardKey,
                  colSpan: r.colSpan ?? null,
                  rowSpan: r.rowSpan ?? null,
                }))
            : starterPlan.seeds.map((s) => ({
                key: (typeof s === 'string' ? s : s.key) as WorkspaceCardKey,
                colSpan: null,
                rowSpan: null,
              }));
        if (sourceKeys.length === 0) return undefined;
        return workspaceCardLayoutApi.arrange(nonprofitId, 'programs', pageId, sourceKeys);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [customOrgKey, customStore, customWs?.pageId, nonprofitId, starterPlan]);

  const placedCustomKeys = useMemo(() => {
    void layoutRev;
    if (!customWs || !starterPlan) return new Set<string>();
    const peeked = customStore.peek?.({ orgKey: customOrgKey, page: 'programs' });
    if (peeked && peeked.length > 0) {
      return new Set(peeked.filter((r) => !r.removed).map((r) => r.key));
    }
    return new Set(starterPlan.seeds.map((s) => (typeof s === 'string' ? s : s.key)));
  }, [customOrgKey, customStore, customWs, layoutRev, starterPlan]);

  const handleAddRecommendedCard = useCallback(
    (cardKey: string) => {
      if (!customWs || !starterPlan) return;
      const scope = { orgKey: customOrgKey, page: 'programs' as const };
      const existing = customStore.peek?.(scope);
      if (existing?.some((r) => r.key === cardKey && !r.removed)) return;
      const baseRows: LayoutRow[] =
        existing && existing.length > 0
          ? existing.filter((r) => r.key !== cardKey)
          : starterPlan.seeds.map((s, idx) => ({
              key: typeof s === 'string' ? s : s.key,
              order: idx,
              colSpan: null,
              rowSpan: null,
              removed: false,
            }));
      const liveCount = baseRows.filter((r) => !r.removed).length;
      const nextRows: LayoutRow[] = [
        ...baseRows,
        { key: cardKey, order: liveCount, colSpan: null, rowSpan: null, removed: false },
      ];
      void customStore.save(scope, nextRows).then(() => {
        setLayoutRev((rev) => rev + 1);
      });
    },
    [customOrgKey, customStore, customWs, starterPlan],
  );

  return { customOrgKey, layoutRev, placedCustomKeys, handleAddRecommendedCard };
}
