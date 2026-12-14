import type { PhilUiAction } from './runtime/philEnvelope';
import type { PhilWorkBuilderLaunch } from './workBuilder/types';
import type {
  PhilBlock,
  PhilCard,
  PhilClarifyQuestion,
  PhilCreationDraft,
  PhilStatus,
} from '@/types/philEnvelope';
import type { PhilLiveToolStep } from './hooks/philLiveToolSteps';
import type { PhilLiveActivity, PhilLiveActivityEntry } from './hooks/philLiveActivity';
import type { PhilTurnBeatItem } from './components/phil-chat-messages/PhilTurnBeats';
import type { PhilTurnReceipt } from './runtime/philTurnReceipt';
import type { PhilTurnEvidenceVerdict } from './runtime/assistant-session/boundEvidenceVerdictClient';
import type { PhilGoalDraftV1 } from './side-portal/sidePortalTypes';
import type {
  PhilDraftBundleItemV1,
  PhilDraftBundleV1,
  PhilExpenseRequestDraftV1,
  PhilIntakeFieldOptionsSourceV1,
  PhilIntakeFormFieldV1,
  PhilIntakeFormV1,
  PhilProgramArtifactDraftV1,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from './philArtifactDraftTypes';

export type {
  PhilGoalDraftV1,
  PhilDraftBundleItemV1,
  PhilDraftBundleV1,
  PhilExpenseRequestDraftV1,
  PhilIntakeFieldOptionsSourceV1,
  PhilIntakeFormFieldV1,
  PhilIntakeFormV1,
  PhilProgramArtifactDraftV1,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
};

/** Optional UX chrome for assistant turns (Phase G - populated when tactical payload includes it). */
export interface PhilTurnPresentation {
  deliverables?: string[];
  actionHints?: string[];
}

export interface PhilConversationSummary {
  id: string;
  title: string;
  preview?: string | null;
  /** Role of the latest non-empty user/assistant message used for `preview` (sidebar unread hint). */
  previewLastRole?: 'user' | 'assistant' | null;
  modeKey?: string | null;
  /** Last-run operator workflow trace labels (from assistant message), for sidebar hover. */
  workflowTraceLabels?: string[] | null;
  date?: string | null;
  archivedAt?: string | null;
  pinnedAt?: string | null;
  /** Sidebar grouping (campaign, event, initiative, etc.) */
  workspaceLabel?: string | null;
  /** Root workspace tab id where the conversation started; locks its color circle. */
  originWorkspaceTab?: string | null;
  /** Conversation owner (auth user id). */
  ownerUserId?: string | null;
  /** Visible to nonprofit teammates when true. */
  sharedWithOrg?: boolean;
  /** Persisted assistant job state (e.g. processing) for sidebar hints. */
  lastJobStatus?: string | null;
  /** Present when this row is a branched retry thread. */
  branchLabel?: string | null;
  branchedFromConversationId?: string | null;
  branchedFromMessageIndex?: number | null;
}

export type PhilCanvasEntityKind = 'campaign' | 'program' | 'event' | 'volunteer';

export interface PhilTaskState {
  id: string;
  title?: string | null;
  status?: string | null;
  capabilityKey?: string | null;
}

export interface PhilCanvasEntity {
  id: string;
  kind: PhilCanvasEntityKind;
  title: string;
  subtitle?: string | null;
  status?: string | null;
  isActive?: boolean;
  source?: 'workspace' | 'thread';
}

export interface PhilCanvasContext {
  activeCampaignId?: string | null;
  activeProgramIds?: string[];
  activeEventIds?: string[];
  activeThreadEntityIds?: string[];
}

export interface CampaignLaunchDraft {
  id: string | null;
  name: string;
  summary: string;
  status: string;
  campaignType: string;
  goalAmount?: number | null;
  targetAudience?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  linkedProgramIds: string[];
  linkedEventIds: string[];
  shellCreated: boolean;
}

export interface PhilTaskPlanItem {
  id: string;
  title: string;
  ownerLabel: string;
  status: 'draft' | 'ready' | 'blocked';
  sequencing: number;
}

export interface PhilTaskPlan {
  summary: string;
  tasks: PhilTaskPlanItem[];
}

export interface PhilCommunicationDraft {
  subject: string;
  body: string;
}

export interface PhilCommunicationBundle {
  staffEmailDraft: PhilCommunicationDraft;
  communityEmailDraft: PhilCommunicationDraft;
  sendPolicy: 'draft_and_approve';
  approvalStatus: 'ready_for_review' | 'approval_route_missing';
  nextStepSummary: string;
}

export interface PhilApprovalPacket {
  status: 'ready_for_review' | 'approval_route_missing';
  approvalRequired: boolean;
  ownerLabel: string;
  approverLabel: string;
  blocker?: string | null;
  sendActions: Array<{
    channel: 'internal_email' | 'community_email';
    status: 'ready_after_approval' | 'blocked_until_route';
  }>;
}

export interface PhilApproverMention {
  id: string;
  name: string;
  role?: string | null;
}

export interface PhilMessage {
  role: 'assistant' | 'user';
  content: string;
  /** Rare tapback emoji reacted onto a user message from the `reaction` stream frame. */
  reactionEmoji?: string | null;
  /** Immediate Beat-1 acknowledgement reply from the `ack` stream frame. */
  ackText?: string | null;
  /** Discrete multi-beat `send_to_user` bubbles streamed live or finalized on the turn. */
  beats?: readonly PhilTurnBeatItem[];
  /** Ephemeral client flag stamped on a newly finalized turn to pace multi-bubble arrival once. */
  freshTurnArrival?: boolean;
  /** Stable voice turn identifier used to upsert live voice replies in-thread. */
  voiceTurnId?: string;
  /** Approvers attached via @mention in the composer on this user turn. */
  approvers?: PhilApproverMention[] | null;
  /** Authoritative v3 terminal status. Never infer this from generic UI-job state. */
  philStatus?: PhilStatus | null;
  /** Server tool trace for transcript disclosure. */
  toolTrace?: Array<Record<string, unknown>>;
  /** Phil server-measured latency in ms. */
  runLatencyMs?: number;
  researchTrace?: Array<Record<string, unknown>>;
  type?: string | null;
  shouldType?: boolean;
  activeEntities?: PhilCanvasEntity[];
  campaignDraft?: CampaignLaunchDraft | null;
  communicationBundle?: PhilCommunicationBundle | null;
  taskPlan?: PhilTaskPlan | null;
  approvalPacket?: PhilApprovalPacket | null;
  uiActions?: PhilUiAction[] | null;
  /** Domain-themed draft / approval intake (see `PhilDomainIntakeCard`). */
  intakeForm?: PhilIntakeFormV1 | null;
  /** Modal-based structured builder for complex workspace objects. */
  workBuilder?: PhilWorkBuilderLaunch | null;
  /** Chat-native canonical memory document card. */
  memoryDocument?: { version: 1; title?: string } | null;
  /** LAM `taskActions` from tactical envelope (server-validated). */
  taskActions?: unknown;
  /** Staged `commits_on_approve` action mirrored from `artifacts.draftAction`. */
  draftAction?: Record<string, unknown> | null;
  /** Native v3 cards rendered by `PhilCardRenderer`. */
  cards?: PhilCard[] | null;
  /** Structured clarifying questions rendered as tappable option chips. */
  clarifyQuestions?: PhilClarifyQuestion[] | null;
  /** The record an ask-first turn is drafting; display only until approval. */
  creationDraft?: PhilCreationDraft | null;
  /** v3 evidence verdict for this turn. */
  evidenceVerdict?: PhilTurnEvidenceVerdict | null;
  /** Native v3 ordered typed-block render list. */
  blocks?: PhilBlock[] | null;
  /** Receipt after optional client execution (`runTaskActionsLive`). */
  lamExecution?: unknown;
  /** Structured summary of outputs + suggested actions (optional envelope field). */
  presentation?: PhilTurnPresentation | null;
  /** Live-merge rows until finalize replaces this assistant bubble. */
  streamingJobId?: string | null;
  /** True while the streaming row's `content` is provisional unverified prose. */
  contentProvisional?: boolean;
  /** Live tool calls relayed from the v3 stream (`tool_start` / `tool_end`). */
  liveToolSteps?: PhilLiveToolStep[];
  /** Retained snapshot of `liveToolSteps` captured at finalize. */
  thinkingLog?: PhilLiveToolStep[];
  /** Turn lifecycle relayed from the v3 stream (`phase_v1` / `eval_v1`). */
  liveActivity?: PhilLiveActivity;
  /** Retained `liveActivity.entries` captured at finalize. */
  activityTrail?: PhilLiveActivityEntry[];
  /** Turn receipt read off the v3 envelope `meta` at finalize. */
  turnReceipt?: PhilTurnReceipt | null;
  /** Pre-floor verified answer text (post cite-or-strip envelope text). */
  verifiedText?: string;
  /** True when streamed model prose was used as the visible answer floor. */
  streamedFloorUsed?: boolean;
  /** Orchestration draft previews (`start_orchestration` program import). */
  draftBundle?: PhilDraftBundleV1 | null;
  /** Program workspace document draft. */
  programArtifactDraft?: PhilProgramArtifactDraftV1 | null;
  vendorArtifactDraft?: PhilVendorArtifactDraftV1 | null;
  expenseRequestDraft?: PhilExpenseRequestDraftV1 | null;
  vendorInvoiceDraft?: PhilVendorInvoiceDraftV1 | null;
  goalDraft?: PhilGoalDraftV1 | null;
  [key: string]: unknown;
}

/** Shown as badges while Phil is working. */
export interface PhilThinkingStep {
  icon?: string;
  label: string;
  key?: string;
  status?: 'pending' | 'active' | 'done';
}

export interface PhilThinkingState {
  isActive: boolean;
  currentStep: string;
  thinkingUi?: 'cursor' | 'legacy';
  logs?: unknown[];
  steps?: PhilThinkingStep[];
  liveActivityLine?: string | null;
  activityLog?: string[];
}
