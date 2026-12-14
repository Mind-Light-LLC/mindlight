import type { PhilActionProposal } from '../philOperatorTypes.ts';
import { hasAssistantActionHandler } from './assistantActionAllowlist.ts';
import type { TaskActionV1 } from './lamTaskActionTypes.ts';
import { expectedRiskForTaskAction } from './riskPolicy.ts';
import { TASK_ACTION_SCHEMA_VERSION } from './taskActionVersion.ts';

const normalizeText = (value: unknown) => String(value ?? '').trim();

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function groundingRefsForProposal(
  proposal: PhilActionProposal,
  sourceContext: Record<string, unknown> | null,
): Record<string, string | null | undefined> | undefined {
  const refs: Record<string, string | null | undefined> = {};
  const payload = asRecord(proposal.payload);
  const grantId =
    normalizeText(payload.grantOpportunityId) || normalizeText(sourceContext?.grantOpportunityId);
  if (grantId) refs.grantOpportunityId = grantId;
  const campaignId = normalizeText(payload.campaignId);
  if (campaignId) refs.campaignId = campaignId;
  return Object.keys(refs).length > 0 ? refs : undefined;
}

/**
 * Projects operator `actionProposals` into LAM `TaskActionV1` steps for server validation
 * and client envelopes. Drops proposals without an `assistantActions` handler.
 */
export function buildTaskActionsFromActionProposals(opts: {
  proposals: PhilActionProposal[];
  sourceContext: Record<string, unknown> | null;
}): TaskActionV1[] {
  const { proposals, sourceContext } = opts;
  const out: TaskActionV1[] = [];
  let step = 0;
  for (const p of proposals) {
    const name = normalizeText(p.actionName);
    if (!name || !hasAssistantActionHandler(name)) continue;
    const args = asRecord(p.payload);
    const risk = expectedRiskForTaskAction('assistant_action', name);
    out.push({
      taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
      stepIndex: step,
      intent: normalizeText(p.title) || name,
      actionKind: 'assistant_action',
      target: name,
      args,
      risk,
      groundingRefs: groundingRefsForProposal(p, sourceContext),
    });
    step += 1;
  }
  return out;
}
