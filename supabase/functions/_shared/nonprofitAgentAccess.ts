/**
 * The per-organization switch for outside agents (MCP-03A).
 *
 * Decided 2026-10-06: agents connecting over MCP are OFF by default for every
 * organization, and an owner or admin turns them on. One row per organization
 * in `public.nonprofit_agent_access`. ON is exactly one state, a live row with
 * `enabled = true`. A missing row, `enabled = false`, and a soft-deleted row
 * are all OFF.
 *
 * A read that errors is neither: `readAgentAccess` throws, and each caller
 * decides. The `mcp` server refuses (fails closed); phil-ops reports the error.
 *
 * Service role only. Browser roles hold SELECT through one member policy and
 * no write grant, so every write arrives through phil-ops `agent-access-set`,
 * which requires owner or admin.
 *
 * No `any`. No em dashes.
 */

export const AGENT_ACCESS_TABLE = 'nonprofit_agent_access';

const COLUMNS = 'enabled, updated_by, updated_at, deleted_at';

/** What an outside agent is told when its organization has the switch off. */
export const AGENTS_OFF_MESSAGE =
  'Outside agents are turned off for this organization. An owner or admin can turn them on in Settings.';

/** What an outside agent is told when the switch could not be read. Never a yes. */
export const AGENT_ACCESS_UNAVAILABLE_MESSAGE =
  'Could not confirm that outside agents are turned on for this organization right now. Please retry.';

export type AgentAccessState = {
  enabled: boolean;
  updatedAt: string | null;
  /** Profile id of the owner or admin who last changed the switch. */
  updatedBy: string | null;
};

type DbError = { message?: string } | null;
type RowResult = PromiseLike<{ data: unknown; error: DbError }>;

/**
 * Narrow structural slice of the supabase-js chain this module uses. A real
 * SupabaseClient is assignable, and tests inject a fake without casts (the
 * `requireMembership` pattern in philEnterprise/membership.ts).
 */
export interface AgentAccessClient {
  from(table: string): {
    select(columns: string): { eq(column: string, value: string): { maybeSingle(): RowResult } };
    upsert(
      values: Record<string, unknown>,
      options: { onConflict: string },
    ): { select(columns: string): { single(): RowResult } };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const stringOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/** A row (or its absence) as the switch's state. Anything but a live enabled row is off. */
export function toAgentAccessState(row: unknown): AgentAccessState {
  if (!isRecord(row)) return { enabled: false, updatedAt: null, updatedBy: null };
  return {
    enabled: row.enabled === true && row.deleted_at === null,
    updatedAt: stringOrNull(row.updated_at),
    updatedBy: stringOrNull(row.updated_by),
  };
}

/** The organization's switch. Throws when the read fails; a failed read is not an answer. */
export async function readAgentAccess(
  db: AgentAccessClient,
  nonprofitId: string,
): Promise<AgentAccessState> {
  const { data, error } = await db
    .from(AGENT_ACCESS_TABLE)
    .select(COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .maybeSingle();
  if (error) {
    throw new Error(`agent access read failed: ${error.message ?? 'unknown error'}`);
  }
  return toAgentAccessState(data);
}

/**
 * Turn outside agents on or off for one organization, naming who did it. Also
 * clears a soft delete, so the stored row always says what was just chosen.
 * The caller has already proved the actor is an owner or admin.
 */
export async function writeAgentAccess(
  db: AgentAccessClient,
  nonprofitId: string,
  enabled: boolean,
  updatedBy: string,
): Promise<AgentAccessState> {
  const { data, error } = await db
    .from(AGENT_ACCESS_TABLE)
    .upsert(
      {
        nonprofit_id: nonprofitId,
        enabled,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      },
      { onConflict: 'nonprofit_id' },
    )
    .select(COLUMNS)
    .single();
  if (error) {
    throw new Error(`agent access write failed: ${error.message ?? 'unknown error'}`);
  }
  const state = toAgentAccessState(data);
  if (state.enabled !== enabled) {
    throw new Error('agent access write did not read back as saved');
  }
  return state;
}
