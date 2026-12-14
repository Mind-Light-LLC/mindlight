/**
 * Thin zero-runtime-cost boundary between `WorkspaceCardPage` and `customViewRuntime`.
 * Keeps `grid.js` within its preload bundle budget by dynamically loading the custom
 * view runtime chunk only for real organization workspaces on v8 card pages.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { removeCard } from './cardLayout';
import type { CardModule, CardRegistry } from './cardModule';
import { cardPageHasSavedTab } from './gridTypes';
import type { CardCatalog, CardLayout, CardPage, LayoutItem } from './gridTypes';
import type {
  CustomViewControllerHooks,
  CustomViewGridEntry,
  CustomViewPageController,
  CustomViewPageState,
} from './customViewRuntime';
import type { CardViewer } from './cardVisibility';
import type { V8CardTrayProps } from './V8CardTray';

export type {
  CustomViewControllerHooks,
  CustomViewGridEntry,
  CustomViewPageController,
  CustomViewPageState,
};

export interface CustomViewPersistTarget {
  readonly savedLayout: CardLayout;
  readonly catalog: CardCatalog;
  readonly change: (next: CardLayout) => void;
}

export interface CustomViewRuntimeModule {
  createCustomViewPageController: (args: {
    readonly nonprofitId: string;
    readonly pageId: string | null;
    readonly page: CardRegistry['page'];
    readonly viewer: CardViewer;
    readonly hooks: CustomViewControllerHooks;
  }) => CustomViewPageController;
  V8CardTray?: ComponentType<V8CardTrayProps>;
  commitSavedCustomCard?: (
    current: CustomViewPersistTarget | null,
    savedKey: string,
    savedEntry: CustomViewGridEntry,
  ) => void;
}

const ORG_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORG_SLUG_OR_UUID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{11,127}$/;
const IDLE_STATE: CustomViewPageState = { buildEnabled: false, entries: [], notice: null };

let cachedRuntime: Promise<CustomViewRuntimeModule> | null = null;

/** Parses `orgKey` (`"<orgId>"` or `"<orgId>:<pageUuid>"`), returning `null` for short test scopes. */
export function parseOrgScopeKey(
  orgKey: string,
): { readonly nonprofitId: string; readonly pageId: string | null } | null {
  const [rawOrg, rawPage] = orgKey.split(':');
  const nonprofitId = rawOrg?.trim() ?? '';
  if (!ORG_SLUG_OR_UUID_RE.test(nonprofitId)) return null;
  const pageId = rawPage && ORG_UUID_RE.test(rawPage.trim()) ? rawPage.trim() : null;
  return { nonprofitId, pageId };
}

/** True for keys owned by the in-place Build with Phil runtime (`view.<uuid>`, `task.<uuid>`, or `draft.phil-*`). */
export function isDynamicCustomCardKey(key: string | null | undefined): boolean {
  return (
    typeof key === 'string' &&
    (key.startsWith('view.') || key.startsWith('task.') || key.startsWith('draft.'))
  );
}

/** Strips temporary `draft.*` cards before persisting layout rows via `CardLayoutStore`. */
export function stripDraftItems(layout: CardLayout): CardLayout {
  return layout.filter((item) => !item.key.startsWith('draft.'));
}

/** Merges static page registry modules and catalog with installed/draft custom card entries. */
export function mergeCustomRegistry(
  registry: CardRegistry,
  entries: readonly CustomViewGridEntry[],
): { readonly catalog: CardCatalog; readonly modules: ReadonlyMap<string, CardModule> } {
  if (!entries.length) return { catalog: registry.catalog, modules: registry.modules };
  const catalog = new Map(registry.catalog);
  const modules = new Map(registry.modules);
  for (const e of entries) {
    if (!modules.has(e.key)) modules.set(e.key, e.module);
    if (!catalog.has(e.key)) catalog.set(e.key, e.module.card);
  }
  return { catalog, modules };
}

/** Appends saved custom cards missing from saved rows plus active drafts at the end of layout. */
export function mergeCustomLayout(
  layout: CardLayout,
  entries: readonly CustomViewGridEntry[],
): CardLayout {
  if (!entries.length) return layout;
  const seen = new Set(layout.map((i) => i.key));
  const extra: LayoutItem[] = entries
    .filter((e) => !seen.has(e.key))
    .map((e, i) => ({
      key: e.key,
      order: layout.length + i,
      ...e.module.card.defaultSize,
      removed: false,
    }));
  return extra.length
    ? [...layout.filter((i) => !i.removed), ...extra, ...layout.filter((i) => i.removed)]
    : layout;
}

/** Lazily loads the custom view runtime chunk (shared with V8CardTray) and caches its promise. */
export function loadCustomViewRuntime(): Promise<CustomViewRuntimeModule> {
  return (cachedRuntime ??=
    // eslint-disable-next-line no-restricted-syntax -- lazy chunk keeps initial grid.js within preload budget
    import('./customViewRuntime').then((m) => ({
      createCustomViewPageController: m.createCustomViewPageController,
      V8CardTray: m.V8CardTray,
      commitSavedCustomCard: m.commitSavedCustomCard,
    })));
}

/** Exported indirection so Vitest spies on `.load` intercept hook calls reliably. */
export const customViewRuntimeLoader = {
  load: (): Promise<CustomViewRuntimeModule> => loadCustomViewRuntime(),
};

/** Clears the cached lazy module promise (for deterministic Vitest isolation). */
export function resetCustomViewRuntimeLoader(): void {
  cachedRuntime = null;
}

/** Hooks WorkspaceCardPage into the lazily-loaded in-place Build with Phil runtime. */
export function useWorkspaceCustomViews(args: {
  readonly enabled: boolean;
  readonly orgKey: string;
  readonly page: CardPage;
  readonly viewer: CardViewer;
  readonly persistRef: { current: CustomViewPersistTarget | null };
  readonly onAnnounce: (message: string) => void;
}) {
  const { enabled, orgKey, page, viewer, persistRef, onAnnounce } = args;
  // A room with no saved tab holds no custom views, so it stays idle like a page with no scope.
  const canSave = cardPageHasSavedTab(page);
  const parsedScope = useMemo(
    () => (enabled && canSave ? parseOrgScopeKey(orgKey) : null),
    [enabled, canSave, orgKey],
  );
  const [state, setState] = useState<CustomViewPageState>(IDLE_STATE);
  const controllerRef = useRef<CustomViewPageController | null>(null);
  const hooksRef = useRef({ persistRef, onAnnounce });
  hooksRef.current = { persistRef, onAnnounce };

  const viewerTier = viewer.tier;
  const viewerRole = viewer.role ?? null;
  useEffect(() => {
    if (!parsedScope) {
      controllerRef.current = null;
      setState(IDLE_STATE);
      return undefined;
    }
    let live = true;
    let controller: CustomViewPageController | null = null;
    const onTabRefresh = () => {
      if (live && controller) void controller.hydrate();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('ml-workspace-tab-refresh', onTabRefresh);
    }
    void customViewRuntimeLoader
      .load()
      .then(async (mod) => {
        if (!live) return;
        controller = mod.createCustomViewPageController({
          nonprofitId: parsedScope.nonprofitId,
          pageId: parsedScope.pageId,
          page,
          viewer: { tier: viewerTier, role: viewerRole },
          hooks: {
            onStateChange: (next) => live && setState(next),
            onDraftSaved: (_draftKey, savedKey, savedEntry) => {
              if (!live) return;
              const cur = hooksRef.current.persistRef.current;
              if (mod.commitSavedCustomCard) {
                mod.commitSavedCustomCard(cur, savedKey, savedEntry);
              } else if (cur) {
                cur.change([
                  ...stripDraftItems(cur.savedLayout),
                  {
                    key: savedKey,
                    order: cur.savedLayout.length,
                    ...savedEntry.module.card.defaultSize,
                    removed: false,
                  },
                ]);
              }
            },
            onCardRemoved: (removedKey) => {
              if (!live) return;
              const cur = hooksRef.current.persistRef.current;
              if (!cur) return;
              const next = stripDraftItems(removeCard(cur.savedLayout, removedKey));
              if (next !== cur.savedLayout) cur.change(next);
            },
            onAnnounce: (msg) => live && hooksRef.current.onAnnounce(msg),
          },
        });
        controllerRef.current = controller;
        await controller.hydrate();
      })
      .catch(() => {
        if (live) {
          controllerRef.current = null;
          setState((prev) => ({ ...prev, buildEnabled: false }));
        }
      });
    return () => {
      live = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('ml-workspace-tab-refresh', onTabRefresh);
      }
      controller?.dispose();
      controllerRef.current = null;
    };
  }, [parsedScope, page, viewerTier, viewerRole]);

  const entries = state.entries;
  return {
    ...state,
    mergeRegistry: (registry: CardRegistry) => mergeCustomRegistry(registry, entries),
    mergeLayout: (layout: CardLayout) => mergeCustomLayout(layout, entries),
    startDraft: (prompt: string) => void controllerRef.current?.startDraft(prompt),
  };
}
