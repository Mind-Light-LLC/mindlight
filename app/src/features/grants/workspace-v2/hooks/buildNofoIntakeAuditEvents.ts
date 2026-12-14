import type { AuditEventInsert } from '@api';
import type { NofoEligibilitySnapshot } from '../../types/intake';

interface BuildNofoIntakeAuditEventsArgs {
  applicationId: string;
  nonprofitId: string;
  grantTitle: string;
  fileName: string;
  requirementCount: number;
  warningCount: number;
  criteriaCount: number;
  eligibility: NofoEligibilitySnapshot | null;
  eligibilityError: string | null;
  hasEligibilityTrail: boolean;
}

export function buildNofoIntakeAuditEvents({
  applicationId,
  nonprofitId,
  grantTitle,
  fileName,
  requirementCount,
  warningCount,
  criteriaCount,
  eligibility,
  eligibilityError,
  hasEligibilityTrail,
}: BuildNofoIntakeAuditEventsArgs): AuditEventInsert[] {
  return [
    {
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      event_type: 'ingestion',
      actor_id: null,
      summary: `Parsed NOFO "${grantTitle}" and recorded ${requirementCount} requirement(s).`,
      detail: {
        method: 'nofo_parse',
        requirement_count: requirementCount,
        file_name: fileName,
        parser: 'grantsApi.parseRfpIntake',
      },
    },
    {
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      event_type: 'eligibility',
      actor_id: null,
      summary: eligibilityError
        ? 'Eligibility analysis did not finish; manual review is required.'
        : eligibility?.isEligible
          ? 'Eligibility analysis: eligible based on the org profile.'
          : `Eligibility analysis: review ${warningCount} warning(s) before applying.`,
      detail: {
        method: hasEligibilityTrail ? 'deterministic_trail' : 'nofo_analyze',
        analysis_status: eligibilityError ? 'failed' : 'completed',
        warning_count: warningCount,
        criteria_count: criteriaCount,
        has_trail: hasEligibilityTrail,
      },
    },
  ];
}
