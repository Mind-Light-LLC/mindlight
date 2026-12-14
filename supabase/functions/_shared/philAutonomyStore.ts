/**
 * Workspace autonomy read (Edge / Deno runtime).
 *
 * Resolves the server-side autonomy level for one workspace. The level lives in
 * `nonprofits.team_settings` under `philAutonomyLevel`, alongside the governance
 * keys that bag already carries (`requireApproval`, `selfRegister`); it is NOT in
 * `module_config`, which is the per-module nav enablement map and is rewritten
 * wholesale by the module settings surface.
 *
 * READ ONLY, and fail-safe rather than fail-open: an absent key, a malformed
 * value, a non-object bag, or an unreachable query all resolve to
 * `DEFAULT_PHIL_AUTONOMY_LEVEL` (`ask`, the most restrictive). A database fault
 * can therefore only tighten the model's reach. This mirrors the fail-soft
 * contract of the sector-knowledge port: the read never throws into a turn.
 *
 * No writer ships in this change: the client still owns the level in
 * localStorage (`src/api/domains/philAutonomy.ts`), so until the settings
 * surface persists it here every workspace reads as `ask`. That is deliberate.
 * `ask` matches today's production behavior (the red-tier action-tools env flag
 * is off), so wiring this in changes nothing until a workspace opts in on
 * purpose.
 *
 * No `any`. No em dashes.
 */

import {
  DEFAULT_PHIL_AUTONOMY_LEVEL,
  parseAutonomyLevel,
  type PhilAutonomyLevel,
} from './philAutonomyPolicy.ts';

/** The `team_settings` key the level is stored under. */
export const PHIL_AUTONOMY_SETTINGS_KEY = 'philAutonomyLevel' as const;

/**
 * Narrow structural slice of the supabase-js chain this module uses, so a test
 * can inject a fake with no cast. A real SupabaseClient is assignable. Same
 * pattern as the membership client seam in `philEnterprise.ts`.
 */
export interface AutonomyReadClient {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        limit(count: number): PromiseLike<{
          data: Array<Record<string, unknown>> | null;
          error: { message?: string } | null;
        }>;
      };
    };
  };
}

/** Pull the level out of an untrusted `team_settings` value. Pure; never throws. */
export function autonomyFromTeamSettings(raw: unknown): PhilAutonomyLevel {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return DEFAULT_PHIL_AUTONOMY_LEVEL;
  }
  return parseAutonomyLevel((raw as Record<string, unknown>)[PHIL_AUTONOMY_SETTINGS_KEY]);
}

/**
 * Read one workspace's autonomy level. Returns the restrictive default on any
 * failure path rather than propagating, so an autonomy lookup can never take
 * down a turn or widen what the model may do.
 */
export async function loadWorkspaceAutonomy(
  client: AutonomyReadClient,
  nonprofitId: string,
): Promise<PhilAutonomyLevel> {
  const id = nonprofitId.trim();
  if (id.length === 0) return DEFAULT_PHIL_AUTONOMY_LEVEL;
  try {
    const { data, error } = await client
      .from('nonprofits')
      .select('team_settings')
      .eq('id', id)
      .limit(1);
    if (error || !data || data.length === 0) {
      if (error) {
        console.warn(
          `[phil-autonomy] read failed, defaulting to ${DEFAULT_PHIL_AUTONOMY_LEVEL}:`,
          error.message ?? 'unknown error',
        );
      }
      return DEFAULT_PHIL_AUTONOMY_LEVEL;
    }
    return autonomyFromTeamSettings(data[0]?.team_settings);
  } catch (cause) {
    console.warn(
      `[phil-autonomy] read threw, defaulting to ${DEFAULT_PHIL_AUTONOMY_LEVEL}:`,
      cause instanceof Error ? cause.message : String(cause),
    );
    return DEFAULT_PHIL_AUTONOMY_LEVEL;
  }
}
