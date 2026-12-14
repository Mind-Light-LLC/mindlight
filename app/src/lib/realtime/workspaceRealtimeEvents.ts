/**
 * Centralized DOM event for workspace-scoped realtime changes.
 *
 * Any page that wants to react to data changes without wiring up its own
 * Supabase channel can either use the `useWorkspaceInvalidate` React hook
 * or listen to this event directly:
 *
 *   window.addEventListener('ml:workspace-data-changed', (evt) => {
 *     const { nonprofitId, tables, changes } = evt.detail;
 *     // ...
 *   });
 *
 * The event is debounced so a transaction that touches several tables fires
 * one event with the aggregate list, not N events.
 */

import type { WorkspaceRealtimeEvent } from './workspaceTables';

export const WORKSPACE_DATA_CHANGED_EVENT = 'ml:workspace-data-changed';

export interface WorkspaceRealtimeChange {
  table: string;
  eventType: Exclude<WorkspaceRealtimeEvent, '*'>;
  new: Record<string, unknown> | null;
  old: Record<string, unknown> | null;
  commitTimestamp: string | null;
}

export interface WorkspaceDataChangedDetail {
  nonprofitId: string;
  /** Deduped list of tables that changed in this debounce window. */
  tables: string[];
  /** Raw change log in arrival order. */
  changes: WorkspaceRealtimeChange[];
}

export type WorkspaceDataChangedEvent = CustomEvent<WorkspaceDataChangedDetail>;

declare global {
  interface WindowEventMap {
    'ml:workspace-data-changed': WorkspaceDataChangedEvent;
  }
}
