import { grantEligibilityDecisionsApi } from '@api';
import { buildEligibilityDecisions, type OrgProfileSnapshot } from '../../eligibility';
import { readEligibilityTrail, type EligibilityCriterion } from '../../types/eligibilityTrail';

/**
 * Persist the deterministic eligibility decisions for one application during
 * intake. Pure-engine build (`buildEligibilityDecisions`) plus a delete-then-
 * insert scoped to `application_id` so a re-parse replaces rather than accumulates.
 *
 * This keeps `useGrantNofoIntake` thin: the hook holds the org snapshot and the
 * raw trail; this helper does the IO. Failures are the caller's to warn-and-
 * continue on (matching the requirements block). No LLM, no em dashes.
 */

/** True for a non-null, non-array object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return null;
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

/**
 * Assemble an OrgProfileSnapshot from the loaded nonprofit row (no new fetch is
 * made here; the caller passes the row it already read via getNonprofitById).
 * `requestedAmount` stays null: no structured column exists on the application.
 */
export function buildOrgProfileSnapshot(nonprofit: unknown): OrgProfileSnapshot {
  const row = isRecord(nonprofit) ? nonprofit : {};
  return {
    irsSubsection: readStringOrNull(row.irs_subsection),
    irsClassification: readStringOrNull(row.irs_classification),
    country: readStringOrNull(row.country) ?? 'US',
    registeredJurisdictions: readStringArray(row.registered_jurisdictions),
    annualRevenue: readNumberOrNull(row.annual_revenue),
    foundedYear: readNumberOrNull(row.founded_year),
    requestedAmount: null,
  };
}

export interface PersistEligibilityDecisionsArgs {
  applicationId: string;
  nonprofitId: string;
  /** The raw eligibility_trail jsonb (from the parser response). */
  trailPayload: unknown;
  /** The loaded nonprofit row for the deterministic snapshot. */
  nonprofit: unknown;
}

/**
 * Build and persist the eligibility decisions. Returns silently when the trail
 * yields no criteria (nothing to write). Delete-then-insert is skipped when there
 * are no inserts, matching the requirements block.
 */
export async function persistEligibilityDecisions(
  args: PersistEligibilityDecisionsArgs,
): Promise<void> {
  const trail = readEligibilityTrail(args.trailPayload);
  const trailCriteria: EligibilityCriterion[] = trail?.criteria ?? [];
  if (trailCriteria.length === 0) return;

  const profile = buildOrgProfileSnapshot(args.nonprofit);
  const { inserts } = buildEligibilityDecisions({
    trailCriteria,
    profile,
    applicationId: args.applicationId,
    nonprofitId: args.nonprofitId,
  });
  if (inserts.length === 0) return;

  await grantEligibilityDecisionsApi.deleteForApplication(args.applicationId);
  const { error } = await grantEligibilityDecisionsApi.bulkInsert(inserts);
  if (error) {
    console.warn('[persistEligibilityDecisions] persistence error:', error.message);
  }
}
