import type { NofoEligibilitySnapshot } from '../../types/intake';
import { utcDateOnly } from '@lib/orgLocalDate';
import type { NofoStepOutcome } from './nofoStepOutcomes';

export type NofoIntakeCompletePayload = {
  applicationId: string;
  grantTitle: string;
  eligibility: NofoEligibilitySnapshot | null;
  /** Present when intake saved but eligibility analysis produced no usable verdict. */
  eligibilityError: string | null;
  /**
   * Per-step truth for the post-parse pipeline. A failed step means the
   * application exists but part of its workspace does not; the verdict window
   * names those parts instead of claiming everything finished.
   */
  stepOutcomes: NofoStepOutcome[];
};

export const NOFO_ELIGIBILITY_UNAVAILABLE_MESSAGE =
  'We could not finish the eligibility check for this NOFO. Your application is saved; open the workspace and review eligibility manually before proceeding.';

export function parseNofoEligibilityResponse(raw: unknown): NofoEligibilitySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.is_eligible !== 'boolean') return null;

  return {
    isEligible: value.is_eligible,
    warnings: Array.isArray(value.warnings)
      ? value.warnings.filter((warning): warning is string => typeof warning === 'string')
      : [],
    summary: typeof value.summary === 'string' ? value.summary : undefined,
    eligibility_criteria: Array.isArray(value.eligibility_criteria)
      ? value.eligibility_criteria.filter(
          (criterion): criterion is string => typeof criterion === 'string',
        )
      : undefined,
    deadlines: Array.isArray(value.deadlines)
      ? value.deadlines.filter((deadline): deadline is string => typeof deadline === 'string')
      : undefined,
    required_documents: Array.isArray(value.required_documents)
      ? value.required_documents.filter(
          (document): document is string => typeof document === 'string',
        )
      : undefined,
  };
}

export function readNofoEligibilityTrail(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const trail = (raw as Record<string, unknown>).eligibility_trail;
  return trail && typeof trail === 'object' && !Array.isArray(trail)
    ? (trail as Record<string, unknown>)
    : null;
}

export function firstNofoDeadline(deadlines: string[] | undefined): string | null {
  if (!deadlines?.length) return null;
  for (const entry of deadlines) {
    const parsed = Date.parse(entry);
    if (!Number.isNaN(parsed)) return utcDateOnly(new Date(parsed));
  }
  return null;
}
