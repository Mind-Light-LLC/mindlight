import type { Dispatch, SetStateAction } from 'react';
import { buildCompletedUiJobs } from '../../runtime/philJobs';
import { mergePhilTacticalResponseFields } from '../../runtime/mergePhilTacticalResponseFields';
import { philAssistantMessageShouldUseTypewriter } from '../../constants/philTypewriter';
import { buildFinalizeArtifactSpreads } from './finalizeArtifactSpreads';
import type { PhilConversationSummary, PhilMessage } from '../../types';
import type { PhilSendMessageRow } from './types';
import {
  pickDraftActionFromArtifacts,
  pickPresentationFromTacticalResponse,
  pickTacticalArtifactsForMessage,
} from './pickTacticalArtifactsForMessage';
import { emitPhilTurnTelemetry } from './emitPhilTurnTelemetry';
import { readPhilTurnRuntimeMeta } from '../philDashboardRuntimePath';
import { listPresentArtifactKinds } from '../../runtime/philArtifactRegistry';
import {
  buildFinalizedThreadRows,
  buildPhilTurnMetaFromDataMeta,
  bumpMapSignalForOrchestrationDrafts,
  bumpTabSignalForWorkItemDraft,
  spreadPhilTurnMetaFields,
  spreadRetainedStreamFields,
  spreadTurnReceiptField,
} from './finalizeTurnWorkspaceHooks';
import type { PhilTurnBeatItem } from '../../components/phil-chat-messages/PhilTurnBeats';
import { mergeAppendOnlyBeats, resolveSendToUserBeats } from './resolveSendToUserBeats';
import { runPhilTurnConversationFollowUp } from './finalizeSuccessfulPhilTurnFollowUp';
import { extractDraftBundleFromPhilToolTrace } from '../../utils/extractDraftBundleFromPhilToolTrace';
import { computePhilResponseFloor, streamedFloorText } from './finalizeSuccessfulPhilTurn.floor';

export interface FinalizeSuccessfulPhilTurnArgs {
  updatedMessages: PhilSendMessageRow[];
  userMessage: string;
  sentAttachment: File | null;
  /** Tactical-shaped payload (may include `envelope`, `data`, taskState, etc.). */
  response: Record<string, unknown>;
  nonprofit: { id?: string } | null | undefined;
  activeConversationId: string | null;
  modeKey: string;
  setMessages: Dispatch<SetStateAction<PhilMessage[]>>;
  setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  setAssistantRuntime?: Dispatch<SetStateAction<unknown>>;
  persistMessages: (
    messages: PhilMessage[],
    conversationId: string | null,
    title: string | null,
    meta?: Record<string, unknown>,
  ) => Promise<{ error: Error | null }>;
  workspacePersist: Record<string, unknown>;
  philDebugId: string | null;
  /** When a v2 work-item draft lands on the thread, nudge the Phil tab badge. */
  bumpTabSignal?: (modeKey: string, delta?: number) => void;
  /** Replace provisional assistant row created for async job streaming (matches `streamingJobId`). */
  replaceStreamingJobId?: string | null;
  /** Must include any provisional streamed assistant row; falls back to `updatedMessages` when absent. */
  messagesSnapshot?: PhilMessage[] | null;
  onAutoTitleFirstTurn?: (
    conversationId: string,
    userMessage: string,
    assistantPreview: string,
  ) => void;
}

export async function finalizeSuccessfulPhilTurn(
  args: FinalizeSuccessfulPhilTurnArgs,
): Promise<void> {
  const {
    updatedMessages,
    userMessage,
    sentAttachment,
    response,
    nonprofit,
    activeConversationId,
    modeKey,
    setMessages,
    setConversations,
    setAssistantRuntime,
    persistMessages,
    workspacePersist,
    philDebugId,
    bumpTabSignal,
    replaceStreamingJobId = null,
    messagesSnapshot = null,
    onAutoTitleFirstTurn,
  } = args;

  const data = (
    response.data != null && typeof response.data === 'object' ? response.data : {}
  ) as Record<string, unknown>;
  const tacticalTraces = mergePhilTacticalResponseFields(response, data);
  const draftBundle = extractDraftBundleFromPhilToolTrace(tacticalTraces.toolTrace);
  const dataMeta =
    data.meta && typeof data.meta === 'object' ? (data.meta as Record<string, unknown>) : null;
  const runLatencyMs =
    typeof dataMeta?.latencyMs === 'number' && Number.isFinite(dataMeta.latencyMs)
      ? dataMeta.latencyMs
      : undefined;
  const dataTaskState = data.taskState as { id?: string } | null | undefined;
  const rawPhilStatus = response.status ?? data.status;
  const philStatus =
    rawPhilStatus === 'completed' ||
    rawPhilStatus === 'blocked' ||
    rawPhilStatus === 'clarify' ||
    rawPhilStatus === 'abstained'
      ? rawPhilStatus
      : null;

  if (response.runtime && setAssistantRuntime) {
    setAssistantRuntime((current: unknown) =>
      current && typeof current === 'object'
        ? {
            ...(current as Record<string, unknown>),
            ...(response.runtime as Record<string, unknown>),
          }
        : (response.runtime as Record<string, unknown>),
    );
  }

  const envelope = response.envelope as
    { message?: { text?: string }; artifacts?: { draftAction?: unknown } } | undefined;
  // The verified answer text is the post cite-or-strip envelope text (falling
  // back to the tactical `data.response` / `data.analysis`). The final visible
  // answer is derived below via `computePhilResponseFloor`, once we know the
  // streamed prose, so verification can never silently collapse a real answer.
  const primaryText =
    envelope?.message?.text || ((data?.response ?? data?.analysis ?? '') as string);
  const verifiedText = typeof primaryText === 'string' ? primaryText.trim() : '';

  const draftActionForJobs =
    pickDraftActionFromArtifacts({
      response,
      data,
      envelope,
    }) ?? null;

  const uiJobs =
    (response.uiJobs as unknown[]) ||
    buildCompletedUiJobs({
      assistantRunId:
        (response.assistantRunId as string | null) || (data?.assistantRunId as string) || null,
      taskStateId:
        (response.taskState as { id?: string } | undefined)?.id || dataTaskState?.id || null,
      prompt: userMessage,
      modeKey,
      sourceTab: modeKey,
      sourceAction: 'Phil operator run',
      workflowTrace: tacticalTraces.workflowTrace,
      calculationResults:
        (response.calculationResults as unknown[]) || (data?.calculationResults as unknown[]) || [],
      missingData: (response.missingData as unknown[]) || (data?.missingData as unknown[]) || [],
      draftAction: draftActionForJobs as Record<string, unknown> | null,
      dataSources: (response.dataSources as unknown[]) || (data?.dataSources as unknown[]) || [],
      phaseSummary: tacticalTraces.phaseSummary,
    });

  const tacticalArtifacts = pickTacticalArtifactsForMessage({
    response,
    data,
    envelope,
  });

  bumpTabSignalForWorkItemDraft(bumpTabSignal, tacticalArtifacts.draftAction);
  bumpMapSignalForOrchestrationDrafts(bumpTabSignal, tacticalTraces.toolTrace);

  const presentation = pickPresentationFromTacticalResponse({
    response,
    data,
    envelope,
  });

  const workflowRequestDraft = response.workflowRequestDraft || data?.workflowRequestDraft || null;

  const {
    entityCard: entityCardFromWorkflow,
    typewriterArtifactsGuard,
    artifactSpreads,
  } = buildFinalizeArtifactSpreads({
    response,
    data: (data as Record<string, unknown> | undefined) ?? null,
    tacticalArtifacts,
    draftBundle,
    presentation,
  });

  const philTurnMetaForStrip = buildPhilTurnMetaFromDataMeta(
    dataMeta,
    Array.isArray(tacticalTraces.researchTrace) ? tacticalTraces.researchTrace.length : 0,
  );

  const provisionalStreamRow =
    replaceStreamingJobId && messagesSnapshot
      ? messagesSnapshot.find((m) => (m as PhilMessage).streamingJobId === replaceStreamingJobId)
      : undefined;

  // The streamed prose (accumulated token-by-token into the provisional row's
  // `content`) is the floor for a normal answer turn: verification/tools may
  // edit it but must never collapse it below what the user already saw.
  const streamedText = streamedFloorText(provisionalStreamRow as PhilMessage | undefined);
  const hasStreamedBeats =
    Array.isArray(provisionalStreamRow?.beats) && provisionalStreamRow.beats.length > 0;
  const { responseContent, streamedFloorUsed } = computePhilResponseFloor({
    verifiedText,
    streamedText,
    philStatus,
    sentAttachment: Boolean(sentAttachment),
  });

  const assistantPayload: PhilSendMessageRow = {
    role: 'assistant',
    content: responseContent,
    freshTurnArrival: true,
    // Retain the pre-floor verified text so verification's substantive edits are
    // never silently lost even when the streamed floor is the visible answer.
    verifiedText,
    philStatus,
    shouldType:
      streamedText.trim().length > 0 || hasStreamedBeats
        ? false
        : philAssistantMessageShouldUseTypewriter(responseContent, typewriterArtifactsGuard),
    entityCard: entityCardFromWorkflow,
    reasoningSummary: response.reasoningSummary || data?.reasoningSummary || null,
    sourceCitations: response.sourceCitations || data?.sourceCitations || [],
    // The v3 evidence verdict, already normalized by the mapper. Additive and
    // v2-safe on the same posture as `cards` / `blocks`: only the v3 mapper
    // populates it, and it is spread only when present, so a v1 / v2 turn stays
    // byte-unchanged and never renders a grounding claim nothing produced.
    ...(response.evidenceVerdict && typeof response.evidenceVerdict === 'object'
      ? { evidenceVerdict: response.evidenceVerdict }
      : {}),
    taskStateId:
      (response.taskState as { id?: string } | undefined)?.id || dataTaskState?.id || null,
    workflowTrace: tacticalTraces.workflowTrace,
    calculationResults: response.calculationResults || data?.calculationResults || [],
    memoryPromotions: response.memoryPromotions || data?.memoryPromotions || [],
    missingData: response.missingData || data?.missingData || [],
    assistantRunId: response.assistantRunId || data?.assistantRunId || null,
    uiJobs,
    uiActions: response.uiActions || data?.uiActions || [],
    modeKey,
    jobStatus: philStatus ?? (uiJobs[0] as { status?: string } | undefined)?.status ?? 'completed',
    phaseSummary: tacticalTraces.phaseSummary,
    runLatencyMs,
    toolTrace: tacticalTraces.toolTrace,
    researchTrace: tacticalTraces.researchTrace,
    circuitEvents: response.circuitEvents || data?.circuitEvents || [],
    operatorPipelineVersion:
      response.operatorPipelineVersion || data?.operatorPipelineVersion || null,
    unknownWorkflow: response.unknownWorkflow || data?.unknownWorkflow || false,
    workflowRequestDraft,
    workflowRequestUserPrompt: userMessage,
    taskActions: (response as { taskActions?: unknown }).taskActions ?? data?.taskActions ?? null,
    activeEntities: tacticalArtifacts.activeEntities,
    campaignDraft: tacticalArtifacts.campaignDraft,
    communicationBundle: tacticalArtifacts.communicationBundle,
    taskPlan: tacticalArtifacts.taskPlan,
    approvalPacket: tacticalArtifacts.approvalPacket,
    eventDraft: tacticalArtifacts.eventDraft,
    programDraft: tacticalArtifacts.programDraft,
    draftAction: tacticalArtifacts.draftAction,
    ...spreadRetainedStreamFields(provisionalStreamRow as PhilMessage | undefined),
    ...spreadTurnReceiptField(dataMeta, response),
    // Telemetry/debug signal: the streamed prose won over collapsed verified
    // text. Absent on turns where the verified text was kept.
    ...(streamedFloorUsed ? { streamedFloorUsed: true } : {}),
    ...(response.runtime && typeof response.runtime === 'object'
      ? { runtime: response.runtime }
      : {}),
    ...spreadPhilTurnMetaFields(philTurnMetaForStrip),
    ...spreadMergedTurnBeats({
      streamedBeats: provisionalStreamRow?.beats,
      finalizedBeats: resolveSendToUserBeats(response, data, envelope),
      responseContent,
    }),
    ...artifactSpreads,
  };

  const runtimeMeta = readPhilTurnRuntimeMeta(response);
  emitPhilTurnTelemetry({
    userMessage,
    modeKey,
    nonprofitId: nonprofit?.id ?? null,
    assistantRow: assistantPayload as Record<string, unknown>,
    responseRuntime: response.runtime,
    runtimeMeta,
  });

  try {
    if (import.meta.env?.DEV) {
      console.info('[Phil] turn_artifacts', {
        clientDebugId: philDebugId,
        artifactKinds: listPresentArtifactKinds(assistantPayload as Record<string, unknown>),
        runtimeMeta,
      });
    }
  } catch {
    /* non-browser */
  }

  const finalMessages = buildFinalizedThreadRows({
    replaceStreamingJobId,
    messagesSnapshot,
    updatedMessages,
    assistantPayload: assistantPayload as PhilSendMessageRow,
  });

  setMessages(finalMessages as PhilMessage[]);

  await runPhilTurnConversationFollowUp({
    activeConversationId,
    finalMessages,
    responseContent,
    userMessage,
    modeKey,
    response,
    dataTaskState,
    uiJobs,
    setConversations,
    persistMessages,
    nonprofit,
    workspacePersist,
    philDebugId,
    onAutoTitleFirstTurn,
  });
}

function spreadMergedTurnBeats(args: {
  streamedBeats?: readonly PhilTurnBeatItem[] | null;
  finalizedBeats?: readonly PhilTurnBeatItem[] | null;
  responseContent: string;
}): Record<string, unknown> {
  const beats = mergeAppendOnlyBeats(args);
  return beats ? { beats } : {};
}
