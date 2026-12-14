/**
 * JSON-safe Phil message shapes for DB + tab-session draft persistence.
 */

export type PhilDraftAttachmentMeta = {
  name: string;
  type: string | null;
  size: number | null;
};

export type PhilSerializedMessage = {
  role: string;
  content: unknown;
  reactionEmoji?: string | null;
  ackText?: string | null;
  philStatus: 'completed' | 'blocked' | 'clarify' | 'abstained' | null;
  type: string | null;
  timestamp: string;
  shouldType: boolean;
  attachment: PhilDraftAttachmentMeta | null;
  actionType: string | null;
  cardData: unknown;
  tool: unknown;
  suggestions: unknown;
  choices: unknown;
  reasoningSummary: unknown;
  sourceCitations: unknown[];
  /**
   * The v3 evidence verdict. Persisted alongside `sourceCitations` on purpose:
   * they are two halves of one claim, and storing the exhibits without the ruling
   * would make a reloaded turn look grounded whenever it showed any citation.
   */
  evidenceVerdict: unknown;
  taskStateId: string | null;
  workflowTrace: unknown[];
  calculationResults: unknown[];
  memoryPromotions: unknown[];
  missingData: unknown[];
  assistantRunId: string | null;
  uiJobs: unknown[];
  actionEnvelope: unknown;
  sourceAction: unknown;
  uiActions: unknown[];
  modeKey: string | null;
  jobId: string | null;
  jobStatus: string | null;
  activeEntities: unknown[];
  campaignDraft: unknown;
  communicationBundle: unknown;
  taskPlan: unknown;
  approvalPacket: unknown;
  phaseSummary: unknown[];
  circuitEvents: unknown[];
  operatorPipelineVersion: number | null;
  toolTrace: unknown[];
  researchTrace: unknown[];
  runLatencyMs: number | null;
  /**
   * Reviewable thinking stream captured at finalize. Absent on a tool-free turn
   * at runtime; stored as [] so a reload can still mount the disclosure.
   */
  thinkingLog: unknown[];
  /**
   * Retained lifecycle trail (phases and gate reports) captured at finalize,
   * shown behind the same disclosure as `thinkingLog`. [] when none arrived.
   */
  activityTrail: unknown[];
  /** The turn receipt (tools offered and called, records read, handback). Null when none. */
  turnReceipt: Record<string, unknown> | null;
  /** Native v3 cards. Empty when the turn emitted none. */
  cards: unknown[];
  /** Native v3 typed blocks. Empty when the turn emitted none. */
  blocks: unknown[];
  /** Staged commits_on_approve payload. Null when the turn staged nothing. */
  draftAction: Record<string, unknown> | null;
  /** LAM steps. Empty when the turn emitted none. */
  taskActions: unknown[];
};

const serializeAttachment = (
  attachment: { name?: string; type?: string; size?: number } | null,
) => {
  if (!attachment) return null;
  return {
    name: attachment.name || 'Attachment',
    type: attachment.type || null,
    size: attachment.size ?? null,
  };
};

const serializePhilStatus = (
  value: unknown,
): 'completed' | 'blocked' | 'clarify' | 'abstained' | null =>
  value === 'completed' || value === 'blocked' || value === 'clarify' || value === 'abstained'
    ? value
    : null;

const THINKING_LOG_CAP = 48;
const ACTIVITY_TRAIL_CAP = 40;
const CARDS_CAP = 8;
const BLOCKS_CAP = 24;
const TASK_ACTIONS_CAP = 16;

const cloneJson = <T>(value: T): T | undefined => {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return undefined;
  }
};

const asUnknownArray = (value: unknown, cap: number): unknown[] => {
  if (!Array.isArray(value) || value.length === 0) return [];
  const cloned = cloneJson(value.slice(0, cap));
  return Array.isArray(cloned) ? cloned : [];
};

const asPlainObject = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const cloned = cloneJson(value as Record<string, unknown>);
  if (!cloned || typeof cloned !== 'object' || Array.isArray(cloned)) return null;
  return cloned;
};

export const serializePhilMessageForStorage = (
  message: Record<string, unknown>,
): PhilSerializedMessage => ({
  role: String(message.role || ''),
  content: message.content,
  ...(typeof message.reactionEmoji === 'string' && message.reactionEmoji.trim().length > 0
    ? { reactionEmoji: message.reactionEmoji.trim() }
    : {}),
  ...(typeof message.ackText === 'string' && message.ackText.trim().length > 0
    ? { ackText: message.ackText.trim() }
    : {}),
  philStatus: serializePhilStatus(message.philStatus),
  type: (message.type as string) || null,
  timestamp: (message.timestamp as string) || new Date().toISOString(),
  shouldType: false,
  attachment: serializeAttachment(
    message.attachment as { name?: string; type?: string; size?: number } | null,
  ),
  actionType: (message.actionType as string) || null,
  cardData: message.cardData ?? null,
  tool: message.tool ?? null,
  suggestions: message.suggestions ?? null,
  choices: message.choices ?? null,
  reasoningSummary: message.reasoningSummary ?? null,
  sourceCitations: Array.isArray(message.sourceCitations) ? message.sourceCitations : [],
  evidenceVerdict:
    message.evidenceVerdict && typeof message.evidenceVerdict === 'object'
      ? message.evidenceVerdict
      : null,
  taskStateId: (message.taskStateId as string) || null,
  workflowTrace: Array.isArray(message.workflowTrace) ? message.workflowTrace : [],
  calculationResults: Array.isArray(message.calculationResults) ? message.calculationResults : [],
  memoryPromotions: Array.isArray(message.memoryPromotions) ? message.memoryPromotions : [],
  missingData: Array.isArray(message.missingData) ? message.missingData : [],
  assistantRunId: (message.assistantRunId as string) || null,
  uiJobs: Array.isArray(message.uiJobs) ? message.uiJobs : [],
  actionEnvelope: message.actionEnvelope ?? null,
  sourceAction: message.sourceAction ?? null,
  uiActions: Array.isArray(message.uiActions) ? message.uiActions : [],
  modeKey: (message.modeKey as string) || null,
  jobId: (message.jobId as string) || null,
  jobStatus: (message.jobStatus as string) || null,
  activeEntities: Array.isArray(message.activeEntities) ? message.activeEntities : [],
  campaignDraft: message.campaignDraft ?? null,
  communicationBundle: message.communicationBundle ?? null,
  taskPlan: message.taskPlan ?? null,
  approvalPacket: message.approvalPacket ?? null,
  phaseSummary: Array.isArray(message.phaseSummary) ? message.phaseSummary : [],
  circuitEvents: Array.isArray(message.circuitEvents) ? message.circuitEvents : [],
  operatorPipelineVersion:
    typeof message.operatorPipelineVersion === 'number' ? message.operatorPipelineVersion : null,
  toolTrace: Array.isArray(message.toolTrace) ? message.toolTrace : [],
  researchTrace: Array.isArray(message.researchTrace) ? message.researchTrace : [],
  runLatencyMs: typeof message.runLatencyMs === 'number' ? message.runLatencyMs : null,
  thinkingLog: asUnknownArray(message.thinkingLog, THINKING_LOG_CAP),
  activityTrail: asUnknownArray(message.activityTrail, ACTIVITY_TRAIL_CAP),
  turnReceipt: asPlainObject(message.turnReceipt),
  cards: asUnknownArray(message.cards, CARDS_CAP),
  blocks: asUnknownArray(message.blocks, BLOCKS_CAP),
  draftAction: asPlainObject(message.draftAction),
  taskActions: asUnknownArray(message.taskActions, TASK_ACTIONS_CAP),
});

export const hydratePhilMessageFromStorage = (message: Record<string, unknown>) => ({
  ...message,
  shouldType: false,
});
