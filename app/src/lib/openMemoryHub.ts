/**
 * The one door into the Memory hub from anywhere below the workspace shell.
 *
 * The hub is a scene overlay, not a dashboard tab: the rail's Memory button
 * opens it by flipping the frame's overlay state, and there is no tab id that
 * addresses it. A body that wants the hub (the Compliance panel's "Open the
 * audit trail") asks the shell through this event, and the shell opens the
 * same overlay the rail does, on the tab the caller named.
 *
 * Until 2026-09-24 that button called `setDashboardTab('knowledge-hub')`,
 * which no workspace answers to, so it rendered "Module Not Found" and the
 * dashboard persisted the dead id and reopened on it.
 *
 * It lives in `@lib`, not the knowledge-hub barrel, on purpose: importing the
 * barrel from a lazy workspace body pulled the whole hub into the chunk every
 * body shares (+5 KB gzipped, caught by bundle:gate). A caller needs the
 * event, not the hub.
 */
export const OPEN_MEMORY_HUB_EVENT = 'ml-open-memory-hub';

/** The hub's rendered tabs; a subset of `KnowledgeHubTabId`. */
export type MemoryHubTab = 'knowledge' | 'audit' | 'memories';

export interface OpenMemoryHubDetail {
  /** Landing tab; omitted means the hub's own default. */
  tab?: MemoryHubTab;
}

export function openMemoryHub(tab?: MemoryHubTab): void {
  window.dispatchEvent(
    new CustomEvent<OpenMemoryHubDetail>(OPEN_MEMORY_HUB_EVENT, { detail: { tab } }),
  );
}
