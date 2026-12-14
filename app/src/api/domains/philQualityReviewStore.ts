/**
 * Workspace-wide persistence for the Phil quality-review opt-out.
 *
 * WHAT THIS IS ABOUT. Every Phil turn is stored verbatim in `public.phil_turns`
 * (`question`, `answer`), and an hourly pg_cron job plus a set of eval scripts
 * send a sample of those rows to a judge model to score answer quality. That is
 * vendor-side automated review of customer conversation content. Until
 * 2026-09-03 it was disclosed in no customer-facing copy and there was no
 * control over it. This module is the writer for the control.
 *
 * WHERE THE ENFORCEMENT ACTUALLY LIVES, AND WHY IT IS NOT HERE. Nothing in the
 * browser reads `phil_turns`; the grader worker and the scripts hold the service
 * key. So this module only records intent. The binding predicate is
 * `public.phil_org_allows_quality_review(text)` in the database, called by
 * `phil_grader_eligible_turns`, `phil_grader_backlog`, and the two
 * service-role-only views the eval scripts read
 * (`20260903154835_phil_quality_review_optout.sql`). Do NOT add a second copy of
 * the rule in TypeScript: two copies is how the switch and the behaviour drift.
 *
 * FAIL-OPEN, DELIBERATELY, AND THAT IS THE OPPOSITE OF `philAutonomyStore`. An
 * absent key, a malformed value, or a failed read all resolve to ENABLED here,
 * because enabled is the behaviour that predates the setting and the SQL
 * predicate resolves the same way. Read that as: the default is the status quo,
 * now disclosed, not a new grant. A reader must not assume this control is a
 * safety boundary that closes under fault; it is a customer preference.
 *
 * READ-MERGE-WRITE, NOT OVERWRITE. `team_settings` is a shared jsonb bag that
 * also carries `philAutonomyLevel` and the four team toggles. Writing
 * `{ philQualityReview }` wholesale would silently delete them, so the current
 * bag is re-read, merged, and written back with every unknown key preserved.
 * The same read-modify-write race `philAutonomyStore` documents applies: two
 * admins saving in the same second can clobber each other, and solving that
 * needs a jsonb-merge RPC, which is red-tier work of its own.
 */

import api from '@api/client';
import { updateNonprofit } from './nonprofits';

/**
 * `api.get` and `api.update` catch their own errors and resolve to
 * `{ data, error }`; neither throws. Reading `.team_settings` off that WRAPPER
 * yields undefined, which the merge treats as an empty bag, which is exactly how
 * `philAutonomyStore` once deleted the four team toggles on every save. Unwrap,
 * and surface the error rather than reporting a write that never landed.
 */
function unwrap<T>(result: { data?: T; error?: unknown } | null | undefined): T {
  if (result?.error) throw result.error;
  return (result?.data ?? null) as T;
}

/** The `team_settings` key `public.phil_org_allows_quality_review` looks for. */
export const PHIL_QUALITY_REVIEW_SETTINGS_KEY = 'philQualityReview';

/**
 * Enabled. Matches the SQL predicate, which opts out only on the literal JSON
 * boolean `false`, and matches what the product did before the setting existed.
 */
export const DEFAULT_PHIL_QUALITY_REVIEW_ENABLED = true;

/** A `team_settings` bag as read from the row: unknown keys must survive a save. */
type TeamSettings = Record<string, unknown>;

function asBag(raw: unknown): TeamSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return { ...(raw as TeamSettings) };
}

/**
 * Pull the flag out of an untrusted `team_settings` value.
 *
 * Only the boolean `false` turns review off. A missing key, a string, a number,
 * `null`, or a non-object bag all resolve to enabled, which mirrors
 * `public.phil_org_allows_quality_review` exactly: that function compares
 * `team_settings -> 'philQualityReview'` against `'false'::jsonb`, so the STRING
 * "false" does not opt out there and must not opt out here either.
 */
export function qualityReviewFromTeamSettings(raw: unknown): boolean {
  const value = asBag(raw)[PHIL_QUALITY_REVIEW_SETTINGS_KEY];
  return value === false ? false : DEFAULT_PHIL_QUALITY_REVIEW_ENABLED;
}

/**
 * Merge the flag into an existing bag, preserving every other key. Pure, so the
 * merge contract is testable without a database.
 */
export function mergeQualityReviewIntoTeamSettings(
  existing: unknown,
  enabled: boolean,
): TeamSettings {
  return { ...asBag(existing), [PHIL_QUALITY_REVIEW_SETTINGS_KEY]: enabled };
}

/**
 * The workspace's stored preference. Resolves to enabled on any fault, matching
 * the database. This value is for DISPLAY: it is not consulted by anything that
 * reads conversation content.
 */
export async function fetchPhilQualityReview(
  nonprofitId: string | null | undefined,
): Promise<boolean> {
  if (!nonprofitId) return DEFAULT_PHIL_QUALITY_REVIEW_ENABLED;
  try {
    const row = unwrap<{ team_settings?: unknown } | null>(
      await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
    );
    return qualityReviewFromTeamSettings(row?.team_settings);
  } catch {
    return DEFAULT_PHIL_QUALITY_REVIEW_ENABLED;
  }
}

/**
 * Persist the preference, preserving the rest of the settings bag. Throws on a
 * failed write so the settings UI can surface it: a privacy control that
 * silently fails to save is worse than an error message, because the customer
 * walks away believing they turned something off.
 */
export async function savePhilQualityReview(
  nonprofitId: string,
  enabled: boolean,
): Promise<boolean> {
  if (!nonprofitId)
    throw new Error('A workspace id is required to save the quality-review setting.');
  if (typeof enabled !== 'boolean') {
    throw new Error(`"${String(enabled)}" is not a valid quality-review setting.`);
  }

  const row = unwrap<{ team_settings?: unknown } | null>(
    await api.get('nonprofits', nonprofitId, { select: 'team_settings' }),
  );
  const merged = mergeQualityReviewIntoTeamSettings(row?.team_settings, enabled);

  unwrap(await updateNonprofit(nonprofitId, { team_settings: merged }));
  return enabled;
}

export interface NonprofitConfidentialModeWrite {
  nonprofitId: string;
  enabled: boolean;
  previousEnabled: boolean;
}

function errorMessageFromUnknown(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

/** Parse the boolean returned by `public.get_nonprofit_confidential_mode(text)`. */
export function parseNonprofitConfidentialModeRead(data: unknown): boolean {
  if (typeof data !== 'boolean') {
    throw new Error('Confidential mode did not return a boolean state.');
  }
  return data;
}

/** Parse the jsonb receipt returned by `public.set_nonprofit_confidential_mode(text, boolean)`. */
export function parseNonprofitConfidentialModeWrite(data: unknown): NonprofitConfidentialModeWrite {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('Confidential mode update did not return a result.');
  }
  const row = data as Record<string, unknown>;
  if (typeof row.enabled !== 'boolean') {
    throw new Error('Confidential mode update did not return an enabled flag.');
  }
  const nonprofitId = typeof row.nonprofit_id === 'string' ? row.nonprofit_id : '';
  const previousEnabled = typeof row.previous_enabled === 'boolean' ? row.previous_enabled : false;
  return {
    nonprofitId,
    enabled: row.enabled,
    previousEnabled,
  };
}

/**
 * Read `public.nonprofits.hipaa_or_confidential_mode` through the authenticated
 * `get_nonprofit_confidential_mode` RPC. Throws on RPC or payload failure so
 * callers can distinguish an authoritative `false` from an unreadable boundary.
 */
export async function fetchNonprofitConfidentialMode(nonprofitId: string): Promise<boolean> {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmed) {
    throw new Error('A workspace id is required to read confidential mode.');
  }
  const result = (await api.rpc('get_nonprofit_confidential_mode', {
    p_nonprofit_id: trimmed,
  })) as { data: unknown; error: unknown };

  if (result?.error) {
    throw new Error(errorMessageFromUnknown(result.error, 'Could not load confidential mode.'));
  }
  return parseNonprofitConfidentialModeRead(result?.data);
}

/**
 * Enable (or, for Mind Light platform admins only, disable) workspace
 * confidential / HIPAA mode via `set_nonprofit_confidential_mode`. Throws when
 * the write fails so the UI never claims protections changed when they did not.
 */
export async function setNonprofitConfidentialMode(
  nonprofitId: string,
  enabled: boolean,
): Promise<NonprofitConfidentialModeWrite> {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmed) {
    throw new Error('A workspace id is required to update confidential mode.');
  }
  if (typeof enabled !== 'boolean') {
    throw new Error('Confidential mode must be true or false.');
  }
  const result = (await api.rpc('set_nonprofit_confidential_mode', {
    p_nonprofit_id: trimmed,
    p_enabled: enabled,
  })) as { data: unknown; error: unknown };

  if (result?.error) {
    throw new Error(errorMessageFromUnknown(result.error, 'Could not update confidential mode.'));
  }
  return parseNonprofitConfidentialModeWrite(result?.data);
}
