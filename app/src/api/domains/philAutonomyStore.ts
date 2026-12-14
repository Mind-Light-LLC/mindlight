/**
 * Workspace-wide persistence for Phil's autonomy level (Track C3).
 *
 * THE GAP THIS CLOSES. The Edge side has read
 * `nonprofits.team_settings.philAutonomyLevel` since the write gate landed, and
 * `awareRunnerPort` strips every write action tool when the level is `ask`.
 * Nothing ever WROTE that key: the level lived in localStorage, per device, so
 * every workspace in production resolved to `ask` no matter what any UI showed.
 * The whole governed-write path was therefore closed by an absent writer rather
 * than by a decision, and no amount of flag-flipping could open it.
 *
 * READ-MERGE-WRITE, NOT OVERWRITE. `team_settings` is a shared jsonb bag that
 * also carries `requireApproval` and `selfRegister`. Writing `{ philAutonomyLevel }`
 * wholesale would silently delete those, so the current bag is read, merged, and
 * written back with every unknown key preserved. There is a small
 * read-modify-write race if two admins save different settings in the same
 * second; that is accepted here rather than solved with a migration, because
 * this is a rarely-touched settings panel and a jsonb-merge RPC is red-tier work
 * that would need its own review.
 *
 * The localStorage helpers in `./philAutonomy` stay: they gate the CLIENT-side
 * approval decision in `assistantActions.execute`, which is a different
 * boundary from the server-side one. This module is the durable, workspace-wide
 * source the Edge honors.
 */

import api from '@api/client';
import { updateNonprofit } from './nonprofits';
import type { PhilAutonomyLevel } from './philAutonomy';

/**
 * `api.get` and `api.update` catch their own errors and resolve to
 * `{ data, error }`; neither ever throws. Reading `.team_settings` off that
 * WRAPPER yields undefined, which the merge below treats as an empty bag, so
 * every save wrote `{ philAutonomyLevel }` alone and deleted the four team
 * toggles this module's header promises to preserve. Unwrap, and surface the
 * error rather than reporting a write that never landed.
 */
function unwrap<T>(result: { data?: T; error?: unknown } | null | undefined): T {
  if (result?.error) throw result.error;
  return (result?.data ?? null) as T;
}

/** The `team_settings` key the Edge reader (`philAutonomyStore.ts`) looks for. */
export const PHIL_AUTONOMY_SETTINGS_KEY = 'philAutonomyLevel';

/** The most restrictive level. Every unreadable or malformed state resolves here. */
export const DEFAULT_PHIL_AUTONOMY_LEVEL: PhilAutonomyLevel = 'ask';

function isLevel(value: unknown): value is PhilAutonomyLevel {
  return value === 'ask' || value === 'safe' || value === 'full';
}

/** A `team_settings` bag as read from the row: unknown keys must survive a save. */
type TeamSettings = Record<string, unknown>;

function asBag(raw: unknown): TeamSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return { ...(raw as TeamSettings) };
}

/**
 * Pull the level out of an untrusted `team_settings` value.
 *
 * Fail-SAFE, never fail-open: an absent key, a malformed value, or a non-object
 * bag all resolve to `ask`, so a bad read can only ever TIGHTEN Phil's reach.
 * Mirrors `autonomyFromTeamSettings` on the Edge exactly.
 */
export function autonomyFromTeamSettings(raw: unknown): PhilAutonomyLevel {
  const bag = asBag(raw);
  const value = bag[PHIL_AUTONOMY_SETTINGS_KEY];
  return isLevel(value) ? value : DEFAULT_PHIL_AUTONOMY_LEVEL;
}

/**
 * Merge a level into an existing `team_settings` bag, preserving every other
 * key. Pure, so the merge contract is testable without a database.
 */
export function mergeAutonomyIntoTeamSettings(
  existing: unknown,
  level: PhilAutonomyLevel,
): TeamSettings {
  return { ...asBag(existing), [PHIL_AUTONOMY_SETTINGS_KEY]: level };
}

/**
 * The workspace's durable autonomy level. Resolves to `ask` on any fault, so a
 * failed read never widens what Phil may do.
 */
export async function fetchPhilAutonomyLevel(
  nonprofitId: string | null | undefined,
): Promise<PhilAutonomyLevel> {
  if (!nonprofitId) return DEFAULT_PHIL_AUTONOMY_LEVEL;
  try {
    const row = unwrap<{ team_settings?: unknown } | null>(
      await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
    );
    return autonomyFromTeamSettings(row?.team_settings);
  } catch {
    return DEFAULT_PHIL_AUTONOMY_LEVEL;
  }
}

/**
 * Persist the workspace's autonomy level, preserving the rest of the settings
 * bag. Throws on a failed write so the settings UI can surface it: silently
 * failing to save a governance control is worse than an error message.
 */
export async function savePhilAutonomyLevel(
  nonprofitId: string,
  level: PhilAutonomyLevel,
): Promise<PhilAutonomyLevel> {
  if (!nonprofitId) throw new Error('A workspace id is required to save the autonomy level.');
  if (!isLevel(level)) throw new Error(`"${String(level)}" is not a valid autonomy level.`);

  const row = unwrap<{ team_settings?: unknown } | null>(
    await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
  );
  const merged = mergeAutonomyIntoTeamSettings(row?.team_settings, level);

  unwrap(await updateNonprofit(nonprofitId, { team_settings: merged }));
  return level;
}
