/**
 * philSendHandler - Core send-message logic for Phil.
 * Heavy branches live under `./philSendHandler/`.
 */
import { buildPhilFailureReport } from '@lib/philDiagnostics';
import { reportPhilOperationalIssue, trackEvent } from '@lib/monitoring';
import { buildPhilSettings } from './philSettings';
import { getActiveLocale } from '@/i18n';
import { runPhilDashboardTacticalTurn } from './philDashboardTacticalTurn';
import {
  classifyPhilError,
  extractPhilErrorCode,
  extractPhilErrorMessage,
  isRetryableFirstRunAccessFailure,
  FIRST_RUN_WORKSPACE_OPENING_MESSAGE,
  mapPhilSendErrorToUserMessage,
} from './philSendErrorRecovery';
import { PROGRAM_WORKSPACE_SOURCE_KIND } from '@lib/programWorkspace.constants';
import { MONEY_ROW_SOURCE_KIND } from '@lib/philSourceContext.constants';
import { buildTacticalHistory } from './philSendHandler/buildTacticalHistory';
import { appendStakeholderDisciplineAgentHint } from './stakeholderDisciplineAgentHint';
import { keepChatAttachment } from './philSendHandler/fileIntake';
import { finalizeSuccessfulPhilTurn } from './philSendHandler/finalizeSuccessfulPhilTurn';
import { startPhilStreamingPlaceholder } from './philSendHandler/startPhilStreamingPlaceholder';
import { buildPhilStreamHandlers } from './philSendHandler/streamHandlers';
import type { PhilMessage } from '../types';
import type { ExecuteSendOptions, PhilSendMessageRow } from './philSendHandler/types';
import { storageApi, type PhilAttachmentRef } from '@api';

export type { ExecuteSendOptions } from './philSendHandler/types';

/**
 * Delay before each first-run onboarding access retry. Long enough for a
 * just-provisioned workspace's membership writes to settle, short enough that
 * the new user still reads it as "Phil is starting up".
 */
export const FIRST_RUN_ACCESS_RETRY_DELAY_MS = 4000;

/** Two retries after the first attempt. The team row often lands a few seconds late. */
export const FIRST_RUN_ACCESS_RETRY_LIMIT = 2;

export const executeSend = async (opts: ExecuteSendOptions) => {
  const {
    userMessage,
    sentAttachment,
    currentMessages,
    nonprofit,
    user,
    assistantRuntime,
    setMessages,
    setIsTyping,
    setThinkingState,
    setAssistantRuntime,
    persistMessages,
    activeConversationId,
    setConversations,
    modeKey,
    pageContext,
    pageEntityId,
    sourceContext,
    abortSignal,
    bumpTabSignal,
    messagesRef,
  } = opts;

  const onAutoTitleFirstTurn = opts.onAutoTitleFirstTurn;

  /**
   * The program whose workspace this turn came from. Forwarded to the Edge as a
   * READ SCOPE, not just analytics: it is what lets Phil answer about this one
   * program's spec, spine, tools, documents, and linked campaigns instead of
   * guessing from the org-wide program list.
   */
  const workspaceProgramId =
    sourceContext &&
    typeof sourceContext === 'object' &&
    sourceContext.kind === PROGRAM_WORKSPACE_SOURCE_KIND &&
    typeof sourceContext.programId === 'string' &&
    sourceContext.programId.trim().length >= 30
      ? sourceContext.programId.trim()
      : null;

  /**
   * The money row this turn was sent about, from a Spending Inbox "ask Phil". It is
   * what lets `expense_categorize` resolve a real transaction and put a class card
   * up instead of abstaining; without it the skill has no target and the turn asks
   * the person to describe a charge the app is already showing them.
   *
   * A pointer, not a permission: the Edge accepts it only when uuid-shaped and the
   * skill's read is scoped to the caller's verified org, so a foreign id resolves to
   * nothing and the turn abstains on the missing row.
   */
  const boundTransactionId =
    sourceContext &&
    typeof sourceContext === 'object' &&
    sourceContext.kind === MONEY_ROW_SOURCE_KIND &&
    typeof sourceContext.transactionId === 'string' &&
    sourceContext.transactionId.trim().length >= 30
      ? sourceContext.transactionId.trim()
      : null;

  if (workspaceProgramId) {
    trackEvent('program_workspace_phil_used', {
      program_id: workspaceProgramId,
      nonprofit_id: nonprofit?.id ?? null,
    });
  }

  const workspacePersist =
    opts.threadWorkspaceLabel !== undefined ? { workspaceLabel: opts.threadWorkspaceLabel } : {};

  const lastMsg = currentMessages[currentMessages.length - 1];
  const alreadyAppended = lastMsg?.role === 'user' && lastMsg?.content === userMessage;
  const updatedMessages: PhilSendMessageRow[] = alreadyAppended
    ? (currentMessages as PhilSendMessageRow[])
    : [...currentMessages, { role: 'user', content: userMessage, attachment: sentAttachment }];

  if (!alreadyAppended) {
    setMessages(updatedMessages as PhilMessage[]);
    setIsTyping(true);
  }

  if (!nonprofit?.id) {
    setIsTyping(false);
    setMessages([
      ...(updatedMessages as PhilMessage[]),
      {
        role: 'assistant',
        type: 'system-error',
        content:
          'Phil needs an active organization. Open mindlight.studio from your nonprofit dashboard and try again.',
        modeKey: modeKey || 'phil',
        jobStatus: 'failed',
      },
    ]);
    return;
  }

  // ONE BRAIN: every message reaches the phil engine. The legacy canned-action
  // interceptor that keyword-matched user language here (bare 'bank' / 'connect' /
  // 'donor data' / 'find grants' stole the turn and fabricated a local reply with
  // no Edge call) is removed. Quick affordances belong to explicit UI buttons or
  // to actions the MODEL chooses (envelope uiActions / staged TaskActions), never
  // to pre-model keyword routing.

  const jobId = `phil-run-${Date.now()}`;
  const { philDebugId, provisionalJobId, streamingReplaceJobId } = startPhilStreamingPlaceholder({
    persistMessages,
    updatedMessages: updatedMessages as PhilMessage[],
    activeConversationId,
    workspacePersist,
    modeKey,
    setMessages,
    setThinkingState,
  });

  // Phil is the single runtime. Live token streaming is on for non-attachment
  // turns from a signed-in user; otherwise the turn finalizes from the envelope.
  const liveStreaming = Boolean(messagesRef && user?.id && !sentAttachment);
  const inferredRuntimePath = 'phil';

  let uploadedPhilAttachmentPath: string | null = null;
  try {
    const userMessageForAgent = appendStakeholderDisciplineAgentHint(userMessage, sourceContext);
    let philAttachmentRefs: PhilAttachmentRef[] = [];

    if (sentAttachment) {
      // EVERY attachment is uploaded, with no filename inspection.
      //
      // This used to branch on an `isNofoUpload` keyword guess over the
      // filename and the message (nofo / guideline / opportunity / rfp /
      // eligibility). When it matched, the upload was SKIPPED entirely, then a
      // public URL was polled five times out of `phil_context_assets` (a table
      // with no live writer), then analyzeNofoEligibility was called with an
      // empty pdfUrl and its throw was swallowed. The result was that the exact
      // documents this product exists to read were the ones silently dropped,
      // behind a chip that looked like it had worked. NOFO parsing has a real
      // home: the grants intake path, which reads the PDF and produces sections
      // and requirements. Chat hands the bytes to the model, which reads them.
      //
      // Fail the turn if this upload fails: answering without the attachment
      // would misrepresent what Phil actually read.
      const upload = user?.id
        ? await storageApi.uploadPhilAttachment(sentAttachment, nonprofit.id, user.id)
        : { ok: false as const, message: 'A signed-in workspace is required to attach a file.' };
      if ('message' in upload) throw new Error(`Phil attachment failed: ${upload.message}`);
      philAttachmentRefs = [upload.ref];
      uploadedPhilAttachmentPath = upload.ref.storagePath;

      // Keep the organisation's own durable copy. Fail-soft: the model already
      // has the bytes, so losing the filing must never cost the user an answer.
      const keptWorkspaceFileId = await keepChatAttachment({
        nonprofitId: nonprofit.id,
        file: sentAttachment,
        userId: user?.id ?? null,
      });
      if (keptWorkspaceFileId) {
        const lastIdx = updatedMessages.length - 1;
        if (lastIdx >= 0 && updatedMessages[lastIdx]?.role === 'user') {
          updatedMessages[lastIdx] = {
            ...updatedMessages[lastIdx],
            workspaceFileId: keptWorkspaceFileId,
          };
        }
        setMessages((prev) => {
          let targetIdx = -1;
          for (let i = prev.length - 1; i >= 0; i -= 1) {
            if (prev[i]?.role === 'user') {
              targetIdx = i;
              break;
            }
          }
          if (targetIdx < 0) return prev;
          return prev.map((row, idx) =>
            idx === targetIdx
              ? ({ ...row, workspaceFileId: keptWorkspaceFileId } as PhilMessage)
              : row,
          );
        });
      }
    }

    const history = buildTacticalHistory(updatedMessages);

    const philSettings = buildPhilSettings();

    const streamHandlers = liveStreaming
      ? buildPhilStreamHandlers(provisionalJobId, setMessages, messagesRef)
      : null;

    const tacticalResponse = await runPhilDashboardTacticalTurn({
      abortSignal,
      nonprofitId: nonprofit.id,
      userMessage: userMessageForAgent,
      historyForTactical: history.slice(0, -1),
      assistantRuntime,
      activeConversationId,
      sentAttachment,
      philSettings,
      modeKey: modeKey || 'phil',
      pageContext: pageContext ?? null,
      pageEntityId: pageEntityId ?? null,
      programId: workspaceProgramId,
      transactionId: boundTransactionId,
      attachments: philAttachmentRefs,
      clientDebugId: philDebugId,
      locale: getActiveLocale(),
      streamHandlers,
    });

    setThinkingState((prev) => ({
      ...prev,
      isActive: false,
      currentStep: '',
      thinkingUi: 'cursor',
      liveActivityLine: null,
      activityLog: [],
    }));

    await finalizeSuccessfulPhilTurn({
      updatedMessages,
      userMessage,
      sentAttachment,
      response: tacticalResponse as Record<string, unknown>,
      nonprofit,
      activeConversationId,
      modeKey: modeKey || 'phil',
      setMessages,
      setConversations,
      setAssistantRuntime,
      persistMessages,
      workspacePersist,
      philDebugId,
      bumpTabSignal,
      replaceStreamingJobId: streamingReplaceJobId,
      messagesSnapshot: messagesRef?.current ?? null,
      onAutoTitleFirstTurn,
    });
    if (
      typeof window !== 'undefined' &&
      (history.slice(0, -1).length === 0 ||
        JSON.stringify(tacticalResponse ?? {}).includes('setup_tailored_workspaces'))
    ) {
      window.dispatchEvent(new CustomEvent('mindlight:refresh-custom-workspaces'));
    }
  } catch (err) {
    const errorMessage = extractPhilErrorMessage(err);
    const errorCode = extractPhilErrorCode(err);
    const settingsSnapshot = buildPhilSettings();
    reportPhilOperationalIssue(
      '[Phil] tactical_agent_failed',
      buildPhilFailureReport(err, {
        phase: 'tactical_turn',
        debugId: philDebugId,
        modeKey: modeKey || 'phil',
        modelId: (settingsSnapshot.model as string) || null,
        nonprofitId: nonprofit?.id ?? null,
        conversationId: activeConversationId,
        displayJobId: jobId,
        functionName: inferredRuntimePath,
      }),
    );
    if (streamingReplaceJobId) {
      setMessages((prev) =>
        prev.filter((m) => (m as PhilMessage).streamingJobId !== streamingReplaceJobId),
      );
    }

    const bucket = classifyPhilError(errorMessage, errorCode);
    const openingRace =
      opts.sourceContext?.jobId === 'new_user_onboarding' &&
      isRetryableFirstRunAccessFailure(errorMessage, errorCode);
    const userFacingMessage = openingRace
      ? FIRST_RUN_WORKSPACE_OPENING_MESSAGE
      : mapPhilSendErrorToUserMessage(errorMessage, errorCode);
    if (import.meta.env.DEV) {
      console.debug('[Phil] send_failed bucket=%s raw=%o', bucket, err);
    }

    // The auto-fired first-run interview retries a pre-model access rejection
    // (403/401/503) while a just-created team row is still landing. Without
    // that wait, the founder's first Phil words are an access denial
    // (2026-08-24 walkthrough). Pre-model rejections have no side effects, so
    // the retries cannot double-run a turn.
    const retryAttempt = opts.firstRunRetryAttempt ?? 0;
    if (openingRace && retryAttempt < FIRST_RUN_ACCESS_RETRY_LIMIT && !abortSignal?.aborted) {
      setThinkingState((prev) => ({
        ...prev,
        isActive: true,
        liveActivityLine: 'Opening your workspace…',
      }));
      await new Promise((resolve) =>
        setTimeout(resolve, FIRST_RUN_ACCESS_RETRY_DELAY_MS * (retryAttempt + 1)),
      );
      if (!abortSignal?.aborted) {
        await executeSend({
          ...opts,
          currentMessages: updatedMessages as PhilMessage[],
          firstRunRetryAttempt: retryAttempt + 1,
        });
        return;
      }
    }

    setThinkingState((p) => ({ ...p, isActive: false, liveActivityLine: null, activityLog: [] }));

    setMessages((prev) => [
      ...prev,
      {
        role: 'assistant',
        type: 'system-error',
        content: userFacingMessage,
        modeKey: modeKey || 'phil',
        jobStatus: 'failed',
      },
    ]);
  } finally {
    if (uploadedPhilAttachmentPath) {
      try {
        await storageApi.removePhilAttachment(uploadedPhilAttachmentPath);
      } catch (error) {
        console.warn('[Phil] transient attachment cleanup failed:', error);
      }
    }
    setIsTyping(false);
  }
};
