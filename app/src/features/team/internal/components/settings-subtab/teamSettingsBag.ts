/**
 * Pure read/merge helpers for the `nonprofits.team_settings` jsonb bag.
 *
 * WHY THIS IS NOT A PLAIN OBJECT SPREAD. `team_settings` is SHARED. This panel
 * owns four booleans; `philAutonomyStore` owns `philAutonomyLevel` in the same
 * column, and the Edge reads that key to decide whether Phil may write at all.
 * Writing `{ ...myFourToggles }` wholesale deletes the other owner's key, so
 * every save here is read-merge-write over only the keys this panel owns.
 *
 * Kept pure and separate from the hook so the merge contract is testable
 * without a database, matching `src/api/domains/philAutonomyStore.ts`.
 */

import { DEFAULT_TOGGLES } from './constants';

export type TeamToggles = {
  selfRegister: boolean;
  requireApproval: boolean;
  emailNotifs: boolean;
  dataExport: boolean;
};

export type ToggleKey = keyof TeamToggles;

/** The only keys this panel may write. Everything else in the bag is someone else's. */
export const TOGGLE_KEYS = Object.keys(DEFAULT_TOGGLES) as ToggleKey[];

type SettingsBag = Record<string, unknown>;

function asBag(raw: unknown): SettingsBag {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return { ...(raw as SettingsBag) };
}

/**
 * Read this panel's four booleans out of an untrusted bag. A missing or
 * non-boolean value falls back to its default rather than rendering `undefined`
 * as "off", so a malformed row cannot silently present a policy as disabled.
 */
export function togglesFromBag(raw: unknown): TeamToggles {
  const bag = asBag(raw);
  const next = { ...DEFAULT_TOGGLES } as TeamToggles;
  for (const key of TOGGLE_KEYS) {
    if (typeof bag[key] === 'boolean') next[key] = bag[key] as boolean;
  }
  return next;
}

/**
 * Merge this panel's toggles onto a freshly-read bag, preserving every key it
 * does not own. `existing` must be the CURRENT bag from the database, not a
 * snapshot taken at mount, or a concurrent change to another owner's key is
 * lost.
 */
export function mergeTogglesIntoBag(existing: unknown, toggles: TeamToggles): SettingsBag {
  const merged = asBag(existing);
  for (const key of TOGGLE_KEYS) merged[key] = toggles[key];
  return merged;
}

/** Which of this panel's keys differ. Used to decide whether a save is owed. */
export function changedToggleKeys(a: TeamToggles, b: TeamToggles): ToggleKey[] {
  return TOGGLE_KEYS.filter((key) => a[key] !== b[key]);
}
