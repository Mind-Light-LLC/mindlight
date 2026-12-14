import api from '@api/client';

/**
 * Parent/child edges for multi-chapter organisations.
 *
 * Read-only from the browser by design. `nonprofit_network_members` grants
 * SELECT to anon and authenticated under `deleted_at is null and status =
 * 'active'`, and has no INSERT, UPDATE or DELETE policy at all, so writes fall
 * to RLS default-deny and are additionally revoked. Creating an edge asserts
 * that one organisation is part of another, which is a governance claim made
 * server-side after evidence, never something a browser session may assert
 * about two organisations it does not own.
 *
 * The read is public because the edge is public: a chapter's own profile
 * already names its parent, and the donor map needs the edges to draw the
 * network layer for anonymous visitors.
 */
export type NonprofitNetworkEdgeRow = {
  parent_nonprofit_id: string;
  child_nonprofit_id: string;
  member_role: string;
  tax_relationship: string;
};

export const nonprofitNetworksApi = {
  /**
   * Every active edge.
   *
   * Deliberately unfiltered and unpaginated. The edge set is two text columns
   * per row and exists only for organisations that actually have chapters, so
   * it is orders of magnitude smaller than the pin feed it annotates: fetching
   * it whole once is cheaper than the round trips a per-organisation lookup
   * would cost while panning. If a network ever grows past a few thousand
   * edges this becomes a viewport-scoped query, not a paginated one, because a
   * partially loaded edge set would suppress some members and reveal others.
   */
  listEdges: async (): Promise<{ data: NonprofitNetworkEdgeRow[]; error: Error | null }> => {
    const r = await api.query('nonprofit_network_members', (q) =>
      q.select('parent_nonprofit_id,child_nonprofit_id,member_role,tax_relationship'),
    );
    return {
      data: (r.data as NonprofitNetworkEdgeRow[] | null) ?? [],
      error: r.error as Error | null,
    };
  },
};
