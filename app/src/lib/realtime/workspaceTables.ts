/**
 * Workspace realtime registry — single source of truth for which tables
 * the `useWorkspaceBus` hook subscribes to on behalf of every signed-in
 * nonprofit member.
 *
 * Adding a new workspace-scoped table later is a two-line change:
 *   1. Add a row to WORKSPACE_TABLES below.
 *   2. Add it to the `supabase_realtime` publication (see
 *      supabase/migrations/20260417140000_realtime_workspace_bus.sql
 *      for the idempotent pattern to reuse in a follow-up migration).
 *
 * Once both are in place, every dashboard screen that reads from that table
 * via TanStack Query (with the standard `['workspace', nonprofitId, ...]`
 * key prefix) or that calls `useWorkspaceInvalidate([...tables], cb)` auto-
 * updates across open tabs within one debounce window (~250ms) of the
 * backend committing.
 */

export type WorkspaceRealtimeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

export interface WorkspaceTableEntry {
  /** Postgres table name (in the public schema) */
  table: string;
  /**
   * Column used to scope events to a single nonprofit. Defaults to
   * `nonprofit_id`; tables whose primary scope is a different column
   * (the `nonprofits` table itself scopes by `id`) override this.
   */
  filterColumn?: string;
  /**
   * Stable key segment appended after `['workspace', nonprofitId, ...]`
   * that TanStack Query consumers can match with
   * `queryClient.invalidateQueries({ queryKey })`.
   */
  queryKey: readonly string[];
  /**
   * Which postgres_changes event(s) to listen for. `*` covers
   * INSERT | UPDATE | DELETE. Keep at `*` unless a table genuinely
   * only cares about one event (rare).
   */
  events?: WorkspaceRealtimeEvent;
}

export const WORKSPACE_TABLES: readonly WorkspaceTableEntry[] = [
  // Organization & identity
  { table: 'nonprofits', filterColumn: 'id', queryKey: ['nonprofit'] as const },
  { table: 'nonprofit_admins', queryKey: ['admins'] as const },
  { table: 'nonprofit_team', queryKey: ['team'] as const },
  { table: 'nonprofit_invitations', queryKey: ['invitations'] as const },
  { table: 'nonprofit_join_requests', queryKey: ['joinRequests'] as const },
  { table: 'nonprofit_claims', queryKey: ['claims'] as const },
  { table: 'nonprofit_board', queryKey: ['board'] as const },

  // Events + live attendance
  { table: 'nonprofit_events', queryKey: ['events'] as const },
  { table: 'event_tickets', queryKey: ['eventTickets'] as const },
  { table: 'event_rsvps', queryKey: ['eventRsvps'] as const },
  { table: 'event_revenue', queryKey: ['eventRevenue'] as const },

  // Programs, grants, forms, volunteers
  { table: 'nonprofit_programs', queryKey: ['programs'] as const },
  { table: 'nonprofit_grant_applications', queryKey: ['grantApplications'] as const },
  { table: 'nonprofit_forms', queryKey: ['forms'] as const },
  { table: 'nonprofit_volunteers', queryKey: ['volunteers'] as const },

  // Fundraising
  { table: 'donations', queryKey: ['donations'] as const },
  { table: 'campaigns', queryKey: ['campaigns'] as const },

  // Marketing & outreach
  { table: 'nonprofit_media_center', queryKey: ['media'] as const },
  { table: 'nonprofit_social_outreach', queryKey: ['socialOutreach'] as const },

  // Financials
  { table: 'financial_transactions', queryKey: ['financialTransactions'] as const },
  { table: 'vendor_invoices', queryKey: ['vendorInvoices'] as const },

  // Workflow queues
  { table: 'protocol_requests', queryKey: ['protocolRequests'] as const },

  // Phil AI pipeline
  { table: 'phil_tasks', queryKey: ['philTasks'] as const },
  { table: 'phil_work_items', queryKey: ['philWorkItems'] as const },
  { table: 'phil_jobs', queryKey: ['philJobs'] as const },
  { table: 'phil_notifications', queryKey: ['philInbox'] as const },
] as const;

export function buildWorkspaceQueryKey(
  nonprofitId: string,
  entry: WorkspaceTableEntry,
): readonly (string | readonly string[])[] {
  return ['workspace', nonprofitId, ...entry.queryKey];
}
