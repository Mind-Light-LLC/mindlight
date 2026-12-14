import type { PhilMessage } from '../types';

/** Snapshot of the latest assistant row for internal canvas/debug UX (derived from messages only). */
export type PhilLastTurnArtifactSummary = {
  hasTaskActions: boolean;
  taskActionCount: number;
  hasLamExecution: boolean;
  hasCampaignDraft: boolean;
  hasActiveEntities: boolean;
  hasIntake: boolean;
  hasWorkBuilder: boolean;
  hasCommunicationBundle: boolean;
  hasTaskPlan: boolean;
  hasApprovalPacket: boolean;
};

export function derivePhilLastTurnArtifactSummary(
  messages: PhilMessage[],
): PhilLastTurnArtifactSummary | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'assistant') continue;
    if (
      m.type === 'audit-log' ||
      m.type === 'action-card' ||
      m.type === 'system-error' ||
      m.type === 'job-window'
    ) {
      continue;
    }

    const ta = m.taskActions;
    const taskActionCount = Array.isArray(ta) ? ta.length : 0;

    return {
      hasTaskActions: taskActionCount > 0,
      taskActionCount,
      hasLamExecution: Boolean(m.lamExecution),
      hasCampaignDraft: Boolean(m.campaignDraft),
      hasActiveEntities: Array.isArray(m.activeEntities) && m.activeEntities.length > 0,
      hasIntake: Boolean(m.intakeForm),
      hasWorkBuilder: Boolean(m.workBuilder),
      hasCommunicationBundle: Boolean(m.communicationBundle),
      hasTaskPlan: Boolean(m.taskPlan),
      hasApprovalPacket: Boolean(m.approvalPacket),
    };
  }
  return null;
}
