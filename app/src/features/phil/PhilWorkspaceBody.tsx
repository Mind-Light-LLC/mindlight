import { useCallback, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { usePhilMainColumnMaxPx } from '@contexts/DashboardChromePrefsContext';
import { PhilEmptyThread } from './components/PhilOpenerSeed';
import { PhilChatMessages } from './components/PhilChatMessages';
import { PhilWorkspaceCanvasRegion } from './components/PhilWorkspaceCanvasRegion';
import { PhilWorkspaceInputStrip } from './components/PhilWorkspaceInputStrip';
import { PhilComposerAccessoryRow } from './components/PhilComposerAccessoryRow';
import PhilFirstRunOnboardingCard from './components/PhilFirstRunOnboardingCard';
import { usePhilCanvas } from './hooks/usePhilCanvas';
import { usePhilLamWiring } from './hooks/usePhilLamWiring';
import { usePhilVoiceCommand } from './hooks/usePhilVoiceCommand';
import { PhilVoiceCommandIndicator } from './components/PhilVoiceCommandIndicator';
import { isPhilPostLamMemoryHintEnabled } from './runtime/philFeatureFlags';
import type { PhilWorkspaceShellProps } from './philWorkspaceShellTypes';
import type { PhilSendOptions } from './hooks/usePhilNetwork';
import type { PhilMessage } from './types';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import type { TaskActionV1 } from './lam';
import { useCampaignComposerGuidance } from './hooks/useCampaignComposerGuidance';
import {
  usePhilIsQueueProcessing,
  usePhilIsTyping,
  usePhilMessages,
  usePhilMessagesSetter,
  usePhilStreamingIdx,
  usePhilStreamingIdxSetter,
  usePhilThinkingState,
} from './contexts/PhilStateContext';

/**
 * Height of the fade at the bottom of the message scroller, and the matching
 * bottom padding on the message column so the last line always clears it.
 */
const PHIL_SCROLL_FADE_PX = 28;
const PHIL_SCROLL_FADE_MASK = `linear-gradient(to bottom, #000 calc(100% - ${PHIL_SCROLL_FADE_PX}px), transparent 100%)`;

export function PhilMainWorkspace(props: PhilWorkspaceShellProps) {
  const { canvasContextRef, handleSend } = props;
  const reduceMotion = useReducedMotion();
  const philMainColumnMaxPx = usePhilMainColumnMaxPx();
  const messages = usePhilMessages();
  const setMessages = usePhilMessagesSetter();
  const streamingIdx = usePhilStreamingIdx();
  const setStreamingIdx = usePhilStreamingIdxSetter();
  const thinkingState = usePhilThinkingState();
  const isTyping = usePhilIsTyping();
  const isQueueProcessing = usePhilIsQueueProcessing();

  const {
    canvasContext,
    canvasState,
    dockEntities,
    activeSelections,
    onSelectEntity,
    lastTurnArtifactSummary,
  } = usePhilCanvas({
    nonprofitId: props.nonprofit?.id,
    activeConversationId: props.activeConversationId,
    messages: messages as PhilMessage[],
  });

  canvasContextRef.current = canvasContext;

  const handlePrimarySend = useCallback(
    (opts?: PhilSendOptions) => {
      const ctx = canvasContextRef.current;
      handleSend({
        sourceContext: ctx?.activeCampaignId ? { jobId: 'campaign_launch' } : null,
        // Forward the composer's hard route (e.g. /grants) so the category
        // mode is authoritative for this send.
        ...(opts ?? {}),
      });
    },
    [canvasContextRef, handleSend],
  );

  // Global push-to-talk (Cmd/Ctrl+;). Routes spoken commands through the same
  // governed send path as typed input; dark until VITE_VOICE_DICTATION=1.
  const { isListening: voiceCommandListening } = usePhilVoiceCommand({
    handleSend,
    canvasContextRef,
    disabled: props.isReadOnlySharedThread,
  });

  const hasMessages = messages.length > 1;
  /** Campaign/comms/approvals/task/entities - mounts full {@link PhilCanvasPanel}. Intake alone uses compact bar only. */
  const hasHeavyArtifacts =
    canvasState.activeEntities.length > 0 ||
    canvasState.campaignDraft !== null ||
    canvasState.communicationBundle !== null ||
    canvasState.taskPlan !== null ||
    canvasState.approvalPacket !== null ||
    canvasState.programArtifactDraft !== null ||
    canvasState.vendorArtifactDraft !== null ||
    canvasState.expenseRequestDraft !== null ||
    canvasState.vendorInvoiceDraft !== null;
  /** Any derived canvas payload (including intake-only) - drives transcript column layout vs empty state. */
  const hasRichCanvasState = hasHeavyArtifacts || canvasState.intakeForm != null;
  const hasCanvasData = hasRichCanvasState || isQueueProcessing;

  const lastUserMessageText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i] as { role?: string; content?: unknown };
      if (m?.role === 'user' && typeof m.content === 'string' && m.content.trim()) {
        return m.content;
      }
    }
    return null;
  }, [messages]);

  /**
   * Active clarifying questions = the clarifyQuestions of the very last message
   * when Phil has just asked (last row is a settled assistant turn). These dock
   * onto the composer as the interactive stepper; older asks stay in-thread as a
   * static record. Null while typing/queue-processing or once the user replies.
   */
  const activeClarifyQuestions = useMemo(() => {
    if (isTyping || isQueueProcessing || props.isReadOnlySharedThread) return null;
    const last = messages[messages.length - 1] as PhilMessage | undefined;
    if (!last || last.role !== 'assistant') return null;
    const qs = (last as { clarifyQuestions?: PhilClarifyQuestion[] | null }).clarifyQuestions;
    return Array.isArray(qs) && qs.length > 0 ? qs : null;
  }, [messages, isTyping, isQueueProcessing, props.isReadOnlySharedThread]);

  /** After at least one user turn, composer placeholder switches to follow-up copy. */
  const composerFollowUp = useMemo(
    () =>
      messages.some((raw) => {
        const m = raw as { role?: string; content?: unknown };
        if (m.role !== 'user') return false;
        return typeof m.content === 'string' && m.content.trim().length > 0;
      }),
    [messages],
  );

  const campaignComposerGuidance = useCampaignComposerGuidance({
    isReadOnlySharedThread: props.isReadOnlySharedThread,
    canvasState: {
      intakeForm: canvasState.intakeForm,
      campaignDraft: canvasState.campaignDraft,
    },
    canvasContext,
    messages: messages as PhilMessage[],
    activePhilModeKey: props.activePhilModeKey,
    programWorkspaceProgramId: props.programWorkspaceProgramId,
  });

  const lamRunner = usePhilLamWiring({
    nonprofitId: props.nonprofit?.id,
    userId: props.user?.id ?? null,
    userEmail: props.user?.email ?? null,
    userName: props.user?.name ?? null,
    conversationId: props.activeConversationId,
    messages: messages as PhilMessage[],
    setMessages,
  });

  const [lamApplyingRunId, setLamApplyingRunId] = useState<string | null>(null);

  // Shared governed-apply path. Both the structured-actions "Apply plan" button
  // (reads `msg.taskActions`) and the v3 card "Apply" affordance (reads the card's
  // own `actions`) route their LAM `TaskActionV1[]` through the SAME runner here,
  // so card actions reuse the existing governance gate (no forked runner, no new
  // action shape). `matchRow` decides which assistant row receives the receipt.
  const applyActionsThroughRunner = useCallback(
    async (
      actions: unknown[],
      runId: string | null,
      taskStateId: string | null,
      matchRow: (row: PhilMessage) => boolean,
    ) => {
      if (!Array.isArray(actions) || actions.length === 0) return;
      setLamApplyingRunId(runId);
      try {
        const receipt = await lamRunner.runApplyPlan(actions, runId, taskStateId);
        if (!receipt) return;

        if (isPhilPostLamMemoryHintEnabled() && typeof window !== 'undefined') {
          const steps = Array.isArray(receipt.steps) ? receipt.steps : [];
          const anyOk = steps.some(
            (s) => s && typeof s === 'object' && (s as { status?: string }).status === 'ok',
          );
          const anyErr = steps.some(
            (s) => s && typeof s === 'object' && (s as { status?: string }).status === 'error',
          );
          if (anyOk && !anyErr) {
            window.dispatchEvent(
              new CustomEvent('show-toast', {
                detail: {
                  message:
                    'Optional: add a one-line note in Phil → Memory so your team sees what changed.',
                  type: 'info',
                },
              }),
            );
          }
        }

        setMessages((prev) => {
          if (runId) {
            return prev.map((m) =>
              m.role === 'assistant' && m.assistantRunId === runId
                ? { ...m, lamExecution: receipt }
                : m,
            );
          }
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i -= 1) {
            const row = next[i] as PhilMessage;
            if (matchRow(row)) {
              next[i] = { ...row, lamExecution: receipt };
              break;
            }
          }
          return next;
        });
      } finally {
        setLamApplyingRunId(null);
      }
    },
    [lamRunner, setMessages],
  );

  const handleApplyLamPlan = useCallback(
    async (msg: PhilMessage) => {
      const raw = msg.taskActions;
      if (!Array.isArray(raw) || raw.length === 0) return;
      const runId =
        typeof msg.assistantRunId === 'string' && msg.assistantRunId.trim()
          ? msg.assistantRunId.trim()
          : null;
      const taskStateId =
        typeof msg.taskStateId === 'string' && msg.taskStateId.trim() ? msg.taskStateId : null;
      await applyActionsThroughRunner(
        raw,
        runId,
        taskStateId,
        (row) => row.role === 'assistant' && Array.isArray(row.taskActions),
      );
    },
    [applyActionsThroughRunner],
  );

  // v3 card "Apply" -> same governed runner as structured-actions. The card's own
  // `actions` (LAM `TaskActionV1[]`) are the payload; the host message supplies
  // run / task identity so the receipt lands on the right row.
  const handleApplyCardActions = useCallback(
    async (actions: TaskActionV1[], msg: PhilMessage) => {
      const runId =
        typeof msg.assistantRunId === 'string' && msg.assistantRunId.trim()
          ? msg.assistantRunId.trim()
          : null;
      const taskStateId =
        typeof msg.taskStateId === 'string' && msg.taskStateId.trim() ? msg.taskStateId : null;
      await applyActionsThroughRunner(
        actions,
        runId,
        taskStateId,
        (row) => row.role === 'assistant' && Array.isArray(row.cards),
      );
    },
    [applyActionsThroughRunner],
  );

  /**
   * A card's "Open X" control. Runs through `runNavigateOnly`, NOT through the
   * apply runner: navigation reads no flag (it is what Phil's own tool contract
   * already promises), and `runTaskActionsLive` still re-validates the target
   * against the closed catalog, the risk policy and this workspace's
   * `allowedTabs`. A card can therefore offer a door it cannot force.
   */
  const handleCardNavigate = useCallback(
    async (action: TaskActionV1, msg: PhilMessage) => {
      const runId =
        typeof msg.assistantRunId === 'string' && msg.assistantRunId.trim()
          ? msg.assistantRunId.trim()
          : null;
      const taskStateId =
        typeof msg.taskStateId === 'string' && msg.taskStateId.trim() ? msg.taskStateId : null;
      await lamRunner.runNavigateOnly([action], runId, taskStateId);
    },
    [lamRunner],
  );

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        minHeight: 0,
      }}
    >
      <PhilVoiceCommandIndicator visible={voiceCommandListening} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0,
          padding: '0 1rem 0rem',
          width: '100%',
        }}
      >
        <div
          ref={props.scrollRef}
          data-testid="phil-thread-scroller"
          style={{
            minWidth: 0,
            width: '100%',
            flex: 1,
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            display: 'flex',
            flexDirection: 'column',
            background: 'transparent',
            borderRadius: 0,
            border: 'none',
            scrollPaddingTop: '4.5rem',
            /*
             * A floor under the composer. The scroller used to end in a hard cut
             * 12px above the input pill, so a long answer was guillotined
             * mid-line and the pill appeared to float on the text. Fading the
             * CONTENT (a mask, not a painted overlay) means this works on any
             * plate colour the surface happens to have, which the island sheet
             * and the full-page view do not share.
             *
             * It can never hide an answer: the message column carries matching
             * bottom padding below, so scrolling to the end always parks the
             * last line above the fade.
             */
            maskImage: PHIL_SCROLL_FADE_MASK,
            WebkitMaskImage: PHIL_SCROLL_FADE_MASK,
          }}
        >
          <motion.div
            key={props.activeConversationId ?? '__none'}
            initial={reduceMotion ? false : { opacity: 0.88, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              maxWidth: philMainColumnMaxPx,
              width: '100%',
              margin: '0 auto',
              padding:
                !hasMessages && !hasCanvasData ? '0' : `1.35rem 1rem ${PHIL_SCROLL_FADE_PX}px`,
              display: 'flex',
              flexDirection: 'column',
              // The quiet empty state sits centered in the rail; once a thread
              // or canvas exists, content flows from the top as before.
              justifyContent: !hasMessages && !hasCanvasData ? 'center' : 'flex-start',
              gap: '0.85rem',
              flex: 1,
            }}
          >
            {!hasMessages && props.hasPendingOnboarding ? (
              <PhilFirstRunOnboardingCard
                nonprofitName={props.nonprofit?.name || 'your organization'}
                loading={props.savingOnboarding}
                onSubmit={props.onFirstRunOnboarding}
              />
            ) : null}

            {!hasMessages && !props.hasPendingOnboarding && <PhilEmptyThread shell={props} />}

            {hasMessages && (
              <PhilChatMessages
                messages={messages}
                setMessages={setMessages}
                setInput={props.wrappedSetInput}
                streamingIdx={streamingIdx}
                setStreamingIdx={setStreamingIdx}
                thinkingState={thinkingState}
                nonprofitId={props.nonprofit?.id}
                userId={props.user?.id ?? null}
                userEmail={props.user?.email ?? null}
                userName={props.user?.name ?? null}
                conversationId={props.activeConversationId}
                allowDomainIntakeSubmit={!props.isReadOnlySharedThread}
                onExecuteUiAction={props.handleUiAction}
                onRewindFromMessage={props.handleRewindFromMessage}
                canRewind={
                  Boolean(props.activeConversationId) &&
                  !isQueueProcessing &&
                  !isTyping &&
                  !props.isReadOnlySharedThread
                }
                onFocusInput={() => props.textareaRef.current?.focus()}
                lamExecutionEnabled={lamRunner.executionEnabled}
                lamApplyingRunId={lamApplyingRunId}
                onApplyLamPlan={handleApplyLamPlan}
                onApplyCardActions={handleApplyCardActions}
                onNavigateFromCard={handleCardNavigate}
                philModeKey={props.activePhilModeKey}
                activeClarifyDocked={Boolean(activeClarifyQuestions)}
              />
            )}

            <PhilWorkspaceCanvasRegion
              hasMessages={hasMessages}
              hasCanvasData={hasCanvasData}
              hasHeavyArtifacts={hasHeavyArtifacts}
              isQueueProcessing={isQueueProcessing}
              isStacked={props.isStacked}
              dockEntities={dockEntities}
              activeSelections={activeSelections}
              onSelectEntity={onSelectEntity}
              activeEntities={canvasState.activeEntities}
              campaignDraft={canvasState.campaignDraft}
              communicationBundle={canvasState.communicationBundle}
              taskPlan={canvasState.taskPlan}
              approvalPacket={canvasState.approvalPacket}
              intakeForm={canvasState.intakeForm}
              programArtifactDraft={canvasState.programArtifactDraft}
              vendorArtifactDraft={canvasState.vendorArtifactDraft}
              expenseRequestDraft={canvasState.expenseRequestDraft}
              vendorInvoiceDraft={canvasState.vendorInvoiceDraft}
              nonprofitId={props.nonprofit?.id}
              internalStaffSurface={false}
              lastTurnArtifactSummary={lastTurnArtifactSummary}
              assistantRuntime={props.assistantRuntime}
            />

            {/*
             * Trailing spacer. Sized imperatively by PhilScrollToBottomSync so
             * the newest user turn can always be scrolled to the top of the
             * viewport, even when the answer is short. Zero-height by default.
             */}
            {hasMessages ? (
              <div data-phil-scroll-spacer aria-hidden style={{ flex: '0 0 auto', minHeight: 0 }} />
            ) : null}
          </motion.div>
        </div>
      </div>

      {/* Host-window accessory (e.g. the dock's autonomy control) sits directly
          above the composer, sharing its gutter and centered column. */}
      <PhilComposerAccessoryRow>{props.composerTopAccessory}</PhilComposerAccessoryRow>

      <PhilWorkspaceInputStrip
        wrappedSetInput={props.wrappedSetInput}
        attachment={props.attachment}
        setAttachment={props.setAttachment}
        fileInputRef={props.fileInputRef}
        textareaRef={props.textareaRef}
        handleFileChange={props.handleFileChange}
        handlePrimarySend={handlePrimarySend}
        isReadOnlySharedThread={props.isReadOnlySharedThread}
        activeSelections={activeSelections}
        nonprofitId={props.nonprofit?.id}
        activeConversationId={props.activeConversationId}
        activePhilModeKey={props.activePhilModeKey}
        lastUserMessageText={lastUserMessageText}
        composerFollowUp={composerFollowUp}
        campaignComposerGuidance={campaignComposerGuidance}
        clarifyQuestions={activeClarifyQuestions}
        onExecuteUiAction={props.handleUiAction}
      />
    </div>
  );
}
