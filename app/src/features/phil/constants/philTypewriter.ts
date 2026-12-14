/** Skip character-by-character animation above this length (latency + fewer moving parts). */
export const PHIL_TYPEWRITER_MAX_MESSAGE_CHARS = 6000;

export function philMessageShouldUseTypewriter(content: string | undefined | null): boolean {
  const len = typeof content === 'string' ? content.length : 0;
  return len > 0 && len <= PHIL_TYPEWRITER_MAX_MESSAGE_CHARS;
}

/** Snapshot fields that imply structured UX beyond prose — skip typewriter so artifacts appear immediately. */
export type PhilTypewriterArtifactGuard = {
  taskActions?: unknown;
  intakeForm?: unknown;
  workBuilder?: unknown;
  campaignDraft?: unknown;
  communicationBundle?: unknown;
  taskPlan?: unknown;
  approvalPacket?: unknown;
  activeEntities?: unknown;
  draftBundle?: unknown;
  programArtifactDraft?: unknown;
  vendorArtifactDraft?: unknown;
  expenseRequestDraft?: unknown;
  vendorInvoiceDraft?: unknown;
};

export function philAssistantMessageShouldUseTypewriter(
  content: string | undefined | null,
  artifacts?: PhilTypewriterArtifactGuard | null,
): boolean {
  if (!philMessageShouldUseTypewriter(content)) return false;
  if (!artifacts) return true;
  if (Array.isArray(artifacts.taskActions) && artifacts.taskActions.length > 0) return false;
  if (artifacts.intakeForm && typeof artifacts.intakeForm === 'object') return false;
  if (artifacts.workBuilder && typeof artifacts.workBuilder === 'object') return false;
  if (artifacts.campaignDraft && typeof artifacts.campaignDraft === 'object') return false;
  if (artifacts.communicationBundle && typeof artifacts.communicationBundle === 'object')
    return false;
  if (artifacts.taskPlan && typeof artifacts.taskPlan === 'object') return false;
  if (artifacts.approvalPacket && typeof artifacts.approvalPacket === 'object') return false;
  if (Array.isArray(artifacts.activeEntities) && artifacts.activeEntities.length > 0) return false;
  if (artifacts.draftBundle && typeof artifacts.draftBundle === 'object') return false;
  if (artifacts.programArtifactDraft && typeof artifacts.programArtifactDraft === 'object')
    return false;
  if (artifacts.vendorArtifactDraft && typeof artifacts.vendorArtifactDraft === 'object')
    return false;
  if (artifacts.expenseRequestDraft && typeof artifacts.expenseRequestDraft === 'object')
    return false;
  if (artifacts.vendorInvoiceDraft && typeof artifacts.vendorInvoiceDraft === 'object')
    return false;
  return true;
}
