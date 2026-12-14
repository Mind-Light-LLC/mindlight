/**
 * The organization grant behind an OAuth caller of the MCP server (MCP-03).
 *
 * One row in `public.mcp_oauth_grants` per (user, OAuth client): the owner or
 * admin's consent for that client to read ONE organization. An OAuth token on
 * its own proves a login; it is this row that names the organization, and the
 * mcp server takes `nonprofit_id` from it, never from the request.
 *
 * A live grant is exactly one state: a row with `revoked_at` and `deleted_at`
 * both null. Anything else, including no row, is no grant. A read that errors
 * throws, and the server answers 503 rather than guessing.
 *
 * Service role only: browser roles hold SELECT on their own rows and no write
 * grant. Created by migration 20261011041225_mcp_oauth_grants.sql (live in
 * production); OAuth sign-in stays off by default until MINDLIGHT_MCP_OAUTH=1
 * (see docs/engineering/MCP_OAUTH_DESIGN.md).
 *
 * No `any`. No em dashes.
 */

export const MCP_OAUTH_GRANTS_TABLE = 'mcp_oauth_grants';

const COLUMNS = 'id, nonprofit_id, user_id, client_id, access, revoked_at, deleted_at';

export type McpOAuthAccess = 'read' | 'read_stage';

export type McpOAuthGrant = {
  grantId: string;
  nonprofitId: string;
  access: McpOAuthAccess;
};

type DbError = { message?: string } | null;
type RowsResult = PromiseLike<{ data: unknown; error: DbError }>;
type WriteResult = PromiseLike<{ error: DbError }>;

/** Narrow structural slice of the supabase-js chain this module uses. */
export interface McpOAuthGrantClient {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        eq(
          column: string,
          value: string,
        ): {
          is(
            column: string,
            value: null,
          ): {
            is(column: string, value: null): { limit(count: number): RowsResult };
          };
        };
      };
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): WriteResult;
    };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A row as a live grant, or null when it is not one. */
export function toMcpOAuthGrant(row: unknown): McpOAuthGrant | null {
  if (!isRecord(row)) return null;
  if (row.revoked_at !== null || row.deleted_at !== null) return null;
  const grantId = typeof row.id === 'string' ? row.id : '';
  const nonprofitId = typeof row.nonprofit_id === 'string' ? row.nonprofit_id.trim() : '';
  const access = row.access === 'read' || row.access === 'read_stage' ? row.access : null;
  if (grantId.length === 0 || nonprofitId.length === 0 || access === null) return null;
  return { grantId, nonprofitId, access };
}

/** The live grant for this user and OAuth client, or null. Throws when the read fails. */
export async function readMcpOAuthGrant(
  db: McpOAuthGrantClient,
  userId: string,
  clientId: string,
): Promise<McpOAuthGrant | null> {
  const cleanUserId = userId.trim();
  const cleanClientId = clientId.trim();
  if (cleanUserId.length === 0 || cleanClientId.length === 0) return null;
  const { data, error } = await db
    .from(MCP_OAUTH_GRANTS_TABLE)
    .select(COLUMNS)
    .eq('user_id', cleanUserId)
    .eq('client_id', cleanClientId)
    .is('revoked_at', null)
    .is('deleted_at', null)
    .limit(1);
  if (error) throw new Error(`mcp_oauth_grants read failed: ${error.message ?? 'unknown error'}`);
  if (!Array.isArray(data) || data.length === 0) return null;
  const first: unknown = data[0];
  if (isRecord(first)) {
    if (typeof first.user_id === 'string' && first.user_id !== cleanUserId) return null;
    if (typeof first.client_id === 'string' && first.client_id !== cleanClientId) return null;
  }
  return toMcpOAuthGrant(first);
}

/** Records last use. Callers swallow its errors: bookkeeping never costs an answer. */
export async function touchMcpOAuthGrant(db: McpOAuthGrantClient, grantId: string): Promise<void> {
  const { error } = await db
    .from(MCP_OAUTH_GRANTS_TABLE)
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', grantId);
  if (error) throw new Error(`mcp_oauth_grants touch failed: ${error.message ?? 'unknown error'}`);
}
