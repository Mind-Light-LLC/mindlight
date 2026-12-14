import { useEffect, useState } from 'react';

const ACTIVE_CUSTOM_WORKSPACE_META_KEY = 'ml_active_custom_workspace_meta_v1';
const CUSTOM_WORKSPACE_META_EVENT = 'ml-custom-workspace-meta-changed';

interface ActiveCustomWorkspaceMeta {
  readonly id: string | null;
  readonly label: string | null;
  readonly pageId: string | null;
}

type PlaceholderLookup = (
  query: { id?: string | null; name?: string | null } | null | undefined,
) => string | null;

let cachedLookup: PlaceholderLookup | null = null;
let lookupPromise: Promise<PlaceholderLookup | null> | null = null;

function loadPlaceholderLookup(): Promise<PlaceholderLookup | null> {
  if (cachedLookup) return Promise.resolve(cachedLookup);
  if (!lookupPromise) {
    // eslint-disable-next-line no-restricted-syntax -- keep @features/widgets out of PhilIslandDock's module graph to avoid circular imports
    lookupPromise = import('@features/widgets')
      .then((mod) => {
        cachedLookup = mod.getWorkspaceBlueprintPlaceholder;
        return cachedLookup;
      })
      .catch(() => null);
  }
  return lookupPromise;
}

function readTrimmedField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseWorkspaceMeta(raw: unknown): ActiveCustomWorkspaceMeta | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const id = readTrimmedField(record, 'id');
  const label = readTrimmedField(record, 'label');
  const pageId = readTrimmedField(record, 'pageId');
  if (!id && !label && !pageId) return null;
  return { id, label, pageId };
}

function readStoredWorkspaceMeta(): ActiveCustomWorkspaceMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_CUSTOM_WORKSPACE_META_KEY);
    if (!raw) return null;
    return parseWorkspaceMeta(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function resolveWithLookup(
  lookup: PlaceholderLookup,
  meta: ActiveCustomWorkspaceMeta | null,
): string | null {
  if (!meta) return null;
  return (
    lookup({ id: meta.id, name: meta.label }) ?? (meta.pageId ? lookup({ id: meta.pageId }) : null)
  );
}

/**
 * Returns the blueprint Phil placeholder for the active custom workspace when
 * viewing the `programs` root tab, or `null` otherwise.
 */
export function useActiveWorkspacePlaceholder(rootTab: string): string | null {
  const [placeholder, setPlaceholder] = useState<string | null>(() =>
    rootTab === 'programs' && cachedLookup
      ? resolveWithLookup(cachedLookup, readStoredWorkspaceMeta())
      : null,
  );

  useEffect(() => {
    if (rootTab !== 'programs') {
      setPlaceholder(null);
      return undefined;
    }

    let cancelled = false;

    const applyMeta = (meta: ActiveCustomWorkspaceMeta | null) => {
      if (!meta) {
        setPlaceholder(null);
        return;
      }
      if (cachedLookup) {
        setPlaceholder(resolveWithLookup(cachedLookup, meta));
        return;
      }
      void loadPlaceholderLookup().then((lookup) => {
        if (!cancelled && lookup) {
          setPlaceholder(resolveWithLookup(lookup, meta));
        }
      });
    };

    const syncFromStorage = () => {
      applyMeta(readStoredWorkspaceMeta());
    };

    syncFromStorage();

    if (typeof window === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const handleMetaEvent = (event: Event) => {
      const customEvent = event as CustomEvent<unknown>;
      if (customEvent.detail === null) {
        setPlaceholder(null);
        return;
      }
      if (customEvent.detail !== undefined) {
        applyMeta(parseWorkspaceMeta(customEvent.detail));
        return;
      }
      syncFromStorage();
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ACTIVE_CUSTOM_WORKSPACE_META_KEY) {
        syncFromStorage();
      }
    };

    window.addEventListener(CUSTOM_WORKSPACE_META_EVENT, handleMetaEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      cancelled = true;
      window.removeEventListener(CUSTOM_WORKSPACE_META_EVENT, handleMetaEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, [rootTab]);

  return rootTab === 'programs' ? placeholder : null;
}
