/**
 * Post-approval NOFO workspace persistence pipeline.
 *
 * Runs only after a grant application row exists (on legacy direct parse or
 * after human approval of a staged NOFO work item). Each step records its own
 * outcome via `createNofoStepRecorder()` so partial failures are surfaced
 * truthfully rather than silently swallowed.
 *
 * No `any`. No em dashes.
 */

import { grantsApi, grantAuditEventsApi, getNonprofitById } from '@api';
import type { NofoEligibilitySnapshot } from '../../types/intake';
import { buildWorkspaceFromExtract as deriveSeeds } from '../../intake/buildWorkspaceFromExtract';
import { buildNofoIntakeAuditEvents } from './buildNofoIntakeAuditEvents';
import { createNofoStepRecorder, type NofoStepOutcome } from './nofoStepOutcomes';
import {
  firstNofoDeadline,
  NOFO_ELIGIBILITY_UNAVAILABLE_MESSAGE,
  parseNofoEligibilityResponse,
  readNofoEligibilityTrail,
} from './nofoEligibilityResult';
import { persistEligibilityDecisions } from './persistEligibilityDecisions';
import { persistNofoRequirements } from './persistNofoRequirements';
import { syncNofoTimelineMilestones } from './syncNofoTimelineMilestones';

export interface AnalyzedNofoEligibility {
  eligibility: NofoEligibilitySnapshot | null;
  eligibilityErrorMessage: string | null;
  eligibilityRaw: unknown;
  eligibilityTrailPayload: Record<string, unknown> | null;
  warningCount: number;
  criteriaCount: number;
}

export async function runNofoEligibilityAnalysis(
  nonprofitId: string,
  guidelineText: string,
): Promise<AnalyzedNofoEligibility> {
  let eligibility: NofoEligibilitySnapshot | null = null;
  let eligibilityErrorMessage: string | null = null;
  let eligibilityRaw: unknown = null;
  let eligibilityTrailPayload: Record<string, unknown> | null = null;
  let warningCount = 0;
  let criteriaCount = 0;

  try {
    const { data: eligRaw, error: eligErr } = await grantsApi.analyzeNofoEligibility({
      nonprofitId,
      guidelineText,
    });
    eligibilityRaw = eligRaw ?? null;
    if (!eligErr && eligRaw) {
      eligibility = parseNofoEligibilityResponse(eligRaw);
      warningCount = eligibility?.warnings?.length ?? 0;
      criteriaCount = eligibility?.eligibility_criteria?.length ?? 0;
      eligibilityTrailPayload = readNofoEligibilityTrail(eligRaw);
    }
    if (!eligibility) {
      eligibilityErrorMessage = NOFO_ELIGIBILITY_UNAVAILABLE_MESSAGE;
    }
  } catch (eligErr) {
    console.warn('[useGrantNofoIntake] eligibility analysis skipped:', eligErr);
    eligibilityErrorMessage = NOFO_ELIGIBILITY_UNAVAILABLE_MESSAGE;
  }

  return {
    eligibility,
    eligibilityErrorMessage,
    eligibilityRaw,
    eligibilityTrailPayload,
    warningCount,
    criteriaCount,
  };
}

export interface CommitNofoWorkspaceInput {
  applicationId: string;
  nonprofitId: string;
  fileName: string;
  grantTitle: string;
  solicParsed: Record<string, unknown> | null;
  analyzed: AnalyzedNofoEligibility;
}

export interface CommitNofoWorkspaceResult {
  milestoneCount: number;
  stepOutcomes: NofoStepOutcome[];
  eligibility: NofoEligibilitySnapshot | null;
  eligibilityErrorMessage: string | null;
}

export async function commitNofoWorkspace(
  input: CommitNofoWorkspaceInput,
): Promise<CommitNofoWorkspaceResult> {
  const { applicationId, nonprofitId, fileName, grantTitle, solicParsed, analyzed } = input;
  const { sections, milestones } = deriveSeeds(solicParsed);
  const steps = createNofoStepRecorder();

  try {
    await grantsApi.scaffoldWorkspace({
      applicationId,
      nonprofitId,
      sections,
      milestones,
    });
    steps.ok('scaffold');
  } catch (scaffoldErr) {
    console.warn('[useGrantNofoIntake] workspace scaffold error:', scaffoldErr);
    steps.fail('scaffold', scaffoldErr);
  }

  try {
    await syncNofoTimelineMilestones({ applicationId, nonprofitId, milestones });
    steps.ok('timeline');
  } catch (timelineErr) {
    console.warn('[useGrantNofoIntake] timeline sync error:', timelineErr);
    steps.fail('timeline', timelineErr);
  }

  let eligibility = analyzed.eligibility;
  let eligibilityErrorMessage = analyzed.eligibilityErrorMessage;
  let eligibilityTrailPayload = analyzed.eligibilityTrailPayload;
  let warningCount = analyzed.warningCount;
  let criteriaCount = analyzed.criteriaCount;

  if (eligibility) {
    try {
      const warnings = eligibility.warnings ?? [];
      const criteria = eligibility.eligibility_criteria ?? [];
      const matchReasons = [
        ...(eligibility.isEligible
          ? ['Eligible based on your nonprofit profile.']
          : ['Review eligibility warnings before applying.']),
        ...warnings.slice(0, 6),
        ...criteria.slice(0, 4),
      ];
      const reminderDate = firstNofoDeadline(eligibility.deadlines);
      await grantsApi.updateApplication(applicationId, {
        match_reasons: matchReasons,
        ...(reminderDate ? { reminder_date: reminderDate } : {}),
        ...(eligibilityTrailPayload ? { eligibility_trail: eligibilityTrailPayload } : {}),
      });
    } catch (updateErr) {
      console.warn('[useGrantNofoIntake] eligibility application update skipped:', updateErr);
      eligibility = null;
      eligibilityTrailPayload = null;
      warningCount = 0;
      criteriaCount = 0;
      eligibilityErrorMessage = NOFO_ELIGIBILITY_UNAVAILABLE_MESSAGE;
    }
  }

  if (eligibilityErrorMessage) {
    steps.fail('eligibility', eligibilityErrorMessage);
  } else {
    steps.ok('eligibility');
  }

  const requirementCount = await persistNofoRequirements({
    extract: solicParsed,
    eligibilityRaw: analyzed.eligibilityRaw,
    applicationId,
    nonprofitId,
    steps,
  });

  try {
    if (eligibilityTrailPayload) {
      const nonprofit = await getNonprofitById(nonprofitId);
      await persistEligibilityDecisions({
        applicationId,
        nonprofitId,
        trailPayload: eligibilityTrailPayload,
        nonprofit,
      });
    }
    steps.ok('decisions');
  } catch (decErr) {
    console.warn('[useGrantNofoIntake] eligibility decisions persistence skipped:', decErr);
    steps.fail('decisions', decErr);
  }

  try {
    await grantAuditEventsApi.recordEvents(
      buildNofoIntakeAuditEvents({
        applicationId,
        nonprofitId,
        grantTitle,
        fileName,
        requirementCount,
        warningCount,
        criteriaCount,
        eligibility,
        eligibilityError: eligibilityErrorMessage,
        hasEligibilityTrail: Boolean(eligibilityTrailPayload),
      }),
    );
    steps.ok('audit');
  } catch (auditErr) {
    console.warn('[useGrantNofoIntake] audit emit skipped:', auditErr);
    steps.fail('audit', auditErr);
  }

  return {
    milestoneCount: milestones.length,
    stepOutcomes: steps.list(),
    eligibility,
    eligibilityErrorMessage,
  };
}
