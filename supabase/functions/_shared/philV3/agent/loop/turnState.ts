import type { PhilV3ClarifyQuestion } from '../../envelope.ts';
import type { ProviderTool, ProviderToolTurn } from '../../providers/types.ts';
import type { ModelUpdateSink } from '../../progressNotes.ts';
import type { RecentActivity } from '../../context/recentActivity.ts';
import type { OrgMeetingContext } from '../../context/meetingContext.ts';
import type { TaskActionV1 } from '../../../lam/lamTaskActionTypes.ts';
import type { RecordConsulted } from '../recordsConsulted.ts';
import type { ToolResultBudget } from '../toolResultBudget.ts';
import type { PlanStep } from '../turnPlan.ts';
import type {
  AgentActionTool,
  AwareGroundingTelemetry,
  AwareTokenUsage,
  AwareTurnArgs,
  AwareTurnResult,
  AwareTurnStop,
  MemoryRecallStatus,
  RetrievalBudget,
  RetrievedSource,
  SendToUserTurnDelivery,
  SendToUserTurnMetadata,
} from '../types.ts';
import type { TurnToolState } from '../../toolPacks/turnTools.ts';
import { finalizeTokenUsage } from './tokenUsage.ts';

/**
 * The turn's per-turn system directives (`awareSystem.ts`), sent after the cache
 * marker as the provider's `volatileSystem`. Declared beside the loop rather than
 * on `AwareTurnArgs` so the mirrored args contract is untouched; absent keeps the
 * request byte-identical.
 */
export type AwareTurnInput = AwareTurnArgs & {
  volatileRules?: string;
  /** Progress notes between tool calls (`../progressNotes.ts`); absent emits nothing. */
  onModelUpdate?: ModelUpdateSink;
  /** "Since you were last here" (context/recentActivity.io.ts); absent adds nothing. */
  recentActivity?: RecentActivity;
  /** Recent meeting notes (Google Meet, Granola, Wispr, etc.), team chat, and deadlines. */
  meetingContext?: OrgMeetingContext;
  /** Who is asking and what their seat covers (access/accessScope.ts); absent adds nothing. */
  accessScope?: RecentActivity['section'];
  /** Offer domain tool packs dynamically via `load_tools`; absent/false offers all tools upfront. */
  enableToolPacks?: boolean;
  /** When `enableToolPacks` is true, also preload domain packs matched from `message`. */
  preloadPromptPacks?: boolean;
};

/**
 * One turn's working state. {@link prepareAwareTurn} builds it before the first round
 * and every later phase reads and advances the same object, so each phase can live in
 * its own function while reading and writing exactly what the single loop body did.
 * The arrays are the turn's accumulators (the result returns these very instances);
 * the mutable scalars are its running spend.
 */
export interface AwareTurnState {
  /** The cached system prefix: identity plus the composed task rules. */
  readonly system: string;
  /** The caller's per-turn directives, before the plan phase adds its feedback. */
  readonly volatileSystem: string;
  /** The candidate provider tools for the turn: read, then action, then clarify. */
  readonly offeredTools: ProviderTool[];
  /** Their names in offer order, for the audit trail (offered vs called). */
  readonly toolsOffered: string[];
  /** Dynamic tool-pack state when `enableToolPacks: true`; `null` keeps static offering. */
  toolPackState: TurnToolState | null;
  readonly actionTools: AgentActionTool[];
  readonly clarifyEnabled: boolean;
  readonly clarifyGroundingEnabled: boolean;
  readonly sendToUserGateEnabled: boolean;
  readonly sendToUserDeliveries: SendToUserTurnDelivery[];
  sendToUserStopPending: boolean;
  readonly memoriesRecalled: number | null;
  readonly memoryRecallStatus: MemoryRecallStatus;
  readonly observedClock: number | null;
  readonly grounded: AwareGroundingTelemetry | null;
  readonly contextBudget: ToolResultBudget;
  readonly history: ProviderToolTurn[];
  readonly retrieved: RetrievedSource[];
  readonly stagedActions: TaskActionV1[];
  readonly recordsConsulted: RecordConsulted[];
  readonly readRecords: string[];
  budget: RetrievalBudget;
  toolCallsMade: number;
  rounds: number;
  lastModelId: string | null;
  lastProvider: string | null;
  tokenUsage: AwareTokenUsage;
  /** The plan phase's steps; empty when the phase is off, failed, or planned nothing. */
  turnPlan: readonly PlanStep[];
  wallClockDeadlineMs: number | undefined;
  deadlineExtendedMs: number;
}

/** How a turn ended: its text, why it stopped, and what only some endings carry. */
export interface AwareTurnEnd {
  readonly text: string;
  readonly stop: AwareTurnStop;
  /** The provider's error code, on a `provider_error` stop only. */
  readonly errorCode?: string;
  /** Whether that error survived retries (transient) or never will (fatal). */
  readonly providerErrorKind?: 'transient' | 'fatal';
  /** The structured clarifying questions a clarify turn ends with. */
  readonly questions?: PhilV3ClarifyQuestion[];
  /** Validated `send_to_user` message and delivery plan when the gate is active. */
  readonly sendToUser?: SendToUserTurnMetadata;
}

/**
 * The structured result of a turn that ends now. Every terminal path builds it here,
 * so each reports the same telemetry in the same field order and differs only in its
 * text, its stop, and the fields that one ending alone carries.
 */
export function awareTurnResult(turn: AwareTurnState, end: AwareTurnEnd): AwareTurnResult {
  return {
    text: end.text,
    retrieved: turn.retrieved,
    stagedActions: turn.stagedActions,
    ...(turn.turnPlan.length > 0 ? { turnPlan: turn.turnPlan } : {}),
    toolsOffered: turn.toolsOffered,
    recordsConsulted: turn.recordsConsulted,
    memoriesRecalled: turn.memoriesRecalled,
    observedClock: turn.observedClock,
    grounded: turn.grounded,
    memoryRecallStatus: turn.memoryRecallStatus,
    stop: end.stop,
    toolCallsMade: turn.toolCallsMade,
    rounds: turn.rounds,
    errorCode: end.errorCode ?? null,
    ...(end.providerErrorKind ? { providerErrorKind: end.providerErrorKind } : {}),
    modelId: turn.lastModelId,
    provider: turn.lastProvider,
    usage: finalizeTokenUsage(turn.tokenUsage),
    ...(end.questions ? { questions: end.questions } : {}),
    ...(end.sendToUser ? { sendToUser: end.sendToUser } : {}),
  };
}
