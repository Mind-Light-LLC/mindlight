import type { PhilRoutingDecision, PhilEvidenceBundle } from './philPolicyEngine.ts';
import type { OrgContextPackV1 } from './buildOrgContextPack.ts';
import { buildPhilStyleAppendix } from './philUserPreferenceInference.ts';

export interface BuildWorkflowPromptArgs {
  nonprofit?: any;
  prompt: string;
  context?: any;
  plan: PhilRoutingDecision;
  evidenceBundle?: PhilEvidenceBundle | null;
  runtimeMemory?: any;
  runtimeApprovalRoute?: any;
  dataCensus?: any;
  userProfile?: any;
  memberContext?: any;
  snapshotSummaries: Record<string, any>;
  calculationResults: any[];
  missingData: any[];
  attachmentContext?: string;
  requestedMode: 'assist' | 'tactical';
  philSettings?: Record<string, any>;
  orgContextPack?: OrgContextPackV1 | null;
}

export const buildWorkflowPrompt = ({
  nonprofit,
  prompt,
  context,
  plan,
  evidenceBundle,
  runtimeMemory,
  runtimeApprovalRoute,
  dataCensus,
  userProfile,
  memberContext,
  snapshotSummaries,
  calculationResults,
  missingData,
  attachmentContext,
  requestedMode,
  philSettings,
  orgContextPack,
}: BuildWorkflowPromptArgs) => {
  const verifiedCalculations = calculationResults.filter((metric) => metric.verified);
  const modelDirective =
    requestedMode === 'assist'
      ? 'Answer clearly and directly, but stay grounded in the verified workflow context.'
      : 'Provide strategic analysis, but only from the verified workflow context and deterministic calculations below.';

  const markdownDirective =
    philSettings?.useMarkdown === false
      ? 'Respond in plain text only.'
      : 'Use light markdown only when it improves readability.';

  return `You are Phil, the AI operating system for ${nonprofit?.name || 'this nonprofit'}.
Mission: ${nonprofit?.mission || 'Not provided'}.
Plan: ${nonprofit?.plan_type || 'free'}.
${nonprofit?.ein ? `EIN: ${nonprofit.ein}.` : ''}

Follow this deterministic workflow:
1. Respect the routed capability and verified data.
2. Use deterministic calculations exactly as provided.
3. Do not invent numbers, trends, entities, or approval chains.
4. If missing data is listed, say the metric is unavailable until verified inputs exist.
5. If the request is a write or execution request, keep the response in draft-and-approve mode.

ROUTING:
${JSON.stringify(
  {
    jobId: plan.jobId,
    jobLabel: plan.jobLabel,
    sourceMode: plan.sourceMode,
    intent: plan.intent,
    approvalMode: plan.approvalMode,
    primaryCapability: plan.primaryCapability,
    primaryPack: plan.primaryPack,
    allowedSkills: plan.allowedSkills,
    allowedResearchTools: plan.allowedResearchTools,
    researchEscalationReason: plan.researchEscalationReason,
    supportingPacks: plan.supportingPacks,
    routeReason: plan.routeReason,
  },
  null,
  2,
).slice(0, 2400)}

JOB CONTRACT:
${JSON.stringify(
  {
    goal: plan.jobGoal,
    outputType: plan.outputType,
    evaluatorId: plan.evaluatorId,
    outputInstruction: plan.outputInstruction,
  },
  null,
  2,
).slice(0, 1600)}

VERIFIED CALCULATIONS:
${JSON.stringify(verifiedCalculations, null, 2).slice(0, 4000)}

MISSING VERIFIED INPUTS:
${JSON.stringify(missingData, null, 2).slice(0, 2200)}

RESEARCH EVIDENCE:
${JSON.stringify(evidenceBundle || {}, null, 2).slice(0, 2600)}

DOMAIN SNAPSHOT SUMMARY:
${JSON.stringify(snapshotSummaries, null, 2).slice(0, 4000)}

MEMORY BUNDLE:
${JSON.stringify((runtimeMemory?.entries || []).slice(0, 12), null, 2).slice(0, 3200)}

APPROVAL ROUTE:
${JSON.stringify(runtimeApprovalRoute || {}, null, 2).slice(0, 1200)}

DATA CENSUS:
${JSON.stringify(dataCensus || {}, null, 2).slice(0, 1200)}

USER CONTEXT:
${JSON.stringify({ userProfile, memberContext }, null, 2).slice(0, 1400)}

EXTRA CONTEXT:
${JSON.stringify(context || {}, null, 2).slice(0, 1800)}

${
  orgContextPack
    ? `ORG CONTEXT PACK (schema v${orgContextPack.schemaVersion}):\n${JSON.stringify(orgContextPack).slice(0, 4200)}\n`
    : ''
}
${attachmentContext ? `UPLOADED CONTEXT:\n${attachmentContext.slice(0, 2400)}\n` : ''}

STYLE:
${modelDirective}
${markdownDirective}
${buildPhilStyleAppendix(philSettings)}

MIND LIGHT VOCABULARY:
- Program = ongoing mission delivery; campaign = time-bound fundraising push. Keep the distinction unless the user collapses it on purpose.
- Synced workspace metrics may include CRM/accounting integrations—do not invent totals not present in verified calculations.

CONVERSATION DISCIPLINE:
- Restate the user's stated facts briefly before adding new questions.
- Ask only for missing verified inputs; do not repeat questions already answered in the USER REQUEST or VERIFIED CALCULATIONS blocks.

USER REQUEST:
${prompt}`;
};
