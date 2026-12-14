/**
 * Persist the normalized, cited requirement rows the NOFO parser already
 * returned (no new LLM call). Delete-then-insert scoped to this application so
 * a re-parse replaces rather than accumulates. Failures warn and continue (the
 * application is still created and Requirements shows its empty state), but
 * every outcome is reported into the step recorder so the verdict window can
 * state what did not finish. Extracted from useGrantNofoIntake to keep that
 * hook under the modularity target.
 */
import { grantRequirementsApi } from '@api';
import {
  buildRequirementsFromExtract,
  type RequirementsNofoExtract,
  type RequirementsEligibilityResponse,
} from '../../intake/buildRequirementsFromExtract';
import type { NofoStepRecorder } from './nofoStepOutcomes';

/** Returns the number of rows the mapper produced, for the audit event. */
export async function persistNofoRequirements(params: {
  extract: unknown;
  eligibilityRaw: unknown;
  applicationId: string;
  nonprofitId: string;
  steps: NofoStepRecorder;
}): Promise<number> {
  const { extract, eligibilityRaw, applicationId, nonprofitId, steps } = params;
  let requirementCount = 0;
  try {
    const requirementRows = buildRequirementsFromExtract({
      extract: extract as RequirementsNofoExtract | null,
      eligibility: eligibilityRaw as RequirementsEligibilityResponse | null,
      applicationId,
      nonprofitId,
    });
    requirementCount = requirementRows.length;
    if (requirementRows.length > 0) {
      await grantRequirementsApi.deleteForApplication(applicationId);
      const { error: reqErr } = await grantRequirementsApi.bulkInsert(requirementRows);
      if (reqErr) {
        console.warn('[useGrantNofoIntake] requirements persistence error:', reqErr.message);
        steps.fail('requirements', reqErr.message);
      } else {
        steps.ok('requirements');
      }
    } else {
      // Nothing to persist is a finished step, not a failed one.
      steps.ok('requirements');
    }
  } catch (reqErr) {
    console.warn('[useGrantNofoIntake] requirements persistence skipped:', reqErr);
    steps.fail('requirements', reqErr);
  }
  return requirementCount;
}
