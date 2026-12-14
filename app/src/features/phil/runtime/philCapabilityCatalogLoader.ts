import { useEffect, useState } from 'react';
import type { PhilManifestCapability } from './philManifest.generated';

/**
 * On-demand access to the full capability catalog.
 *
 * The catalog (descriptions, details, inputs for every world-model capability)
 * is the largest part of the generated Phil manifest and grows with every
 * declared tool, but only the skills palette and Settings read it. Loading it
 * here, through one dynamic import, keeps it out of the shared eager chunk the
 * bundle gate measures. Eager code that needs a name or a label reads
 * PHIL_CAPABILITY_INDEX from philManifest.generated.ts instead.
 */
export type PhilCapabilityCatalog = readonly PhilManifestCapability[];

const EMPTY: PhilCapabilityCatalog = [];

let cached: PhilCapabilityCatalog | null = null;
let pending: Promise<PhilCapabilityCatalog> | null = null;

function importCatalog(): Promise<PhilCapabilityCatalog> {
  // eslint-disable-next-line no-restricted-syntax -- Code splitting keeps the capability catalog out of the shared eager chunk.
  return import('./philCapabilityCatalog.generated').then((mod) => mod.PHIL_CAPABILITY_CATALOG);
}

/** Load the catalog once; later calls share the same promise or the cached rows. */
export function loadPhilCapabilityCatalog(): Promise<PhilCapabilityCatalog> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = importCatalog().then(
      (catalog) => {
        cached = catalog;
        return catalog;
      },
      (error: unknown) => {
        // Forget the failed attempt so the next caller retries (a chunk can
        // fail to load across a deploy); this caller still sees the failure.
        pending = null;
        throw error;
      },
    );
  }
  return pending;
}

export type PhilCapabilityCatalogState = {
  /** The rows, or an empty list until they arrive. */
  catalog: PhilCapabilityCatalog;
  /** True until the rows arrive or the load fails. */
  loading: boolean;
  /** True when the load failed; a later mount retries. */
  failed: boolean;
};

/**
 * The catalog for a component: empty and `loading` on the first render when it
 * has not been fetched yet, then the full rows. Renders with the rows at once
 * when an earlier caller already loaded them.
 */
export function usePhilCapabilityCatalog(): PhilCapabilityCatalogState {
  const [catalog, setCatalog] = useState<PhilCapabilityCatalog | null>(cached);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (catalog) return undefined;
    let live = true;
    loadPhilCapabilityCatalog().then(
      (rows) => {
        if (live) setCatalog(rows);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [catalog]);

  return { catalog: catalog ?? EMPTY, loading: catalog === null && !failed, failed };
}

/** Test seam: forget the cached catalog so a test can observe a fresh load. */
export function resetPhilCapabilityCatalogForTest(): void {
  cached = null;
  pending = null;
}
