import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@components/ui/Toast';
import { usePhilViewLogic } from './hooks/usePhilViewLogic';
import neutralSurface from './philNeutralSurface.module.css';
import { usePhilProgramWorkspaceSticky } from './hooks/usePhilProgramWorkspaceSticky';
import { useAccountSensor } from './hooks/useAccountSensor';
import {
  PhilMessagesRefBinder,
  PhilScrollToBottomSync,
  PhilStreamingIndexSync,
  PhilTextareaAutosizeSync,
  PhilWorkingConversationSync,
} from './components/PhilChatSurfaceSync';
import PhilSettings from './components/PhilSettings';
import { PhilWorkspaceToolsSheet } from './components/PhilWorkspaceToolsSheet';
import {
  PhilKnowledgeHubMount,
  PhilOnboardingStorageMount,
  PhilTabDraftMount,
  runWorkspaceSetupTurn,
} from './PhilViewAuxiliaryMounts';
import { PhilSetupLadderProgressMount } from './PhilSetupLadderProgressMount';
import { PhilConnectorStreamArrivalMount } from './hooks/usePhilConnectorStreamArrival';
import { PhilWorkspaceShell } from './PhilViewWorkspace';
import { PhilLiveVoiceErrorBanner } from './components/PhilLiveVoiceErrorBanner';
import { executePhilUiAction } from './runtime/philUiActionBus';
import { usePhilQuickStartRankerInput } from './hooks/usePhilQuickStartRankerInput';
import type { PhilFirstRunOnboardingPayload } from './components/PhilFirstRunOnboardingCard';
import type { QuickStartCard } from './runtime/quickStartTypes';
import type { PhilCanvasContext } from './types';
import type { PhilUiAction } from './runtime/philEnvelope';

const PHIL_ONBOARDING_PROMPT_STORAGE_KEY = 'mindlight_phil_onboarding_prompt';

type StarterPayload =
  | string
  | {
      prompt: string;
      sourceContext?: Record<string, unknown> | null;
      canvasContext?: PhilCanvasContext | null;
    };

export function PhilViewContent({
  nonprofit,
  user,
  donations = [],
  events = [],
  volunteers = [],
  team = [],
  suppressSurfaceHeaderChrome = false,
  programWorkspaceProgramId = null,
  surfaceAccentHex = null,
  composerTopAccessory = null,
}: {
  nonprofit: { id?: string; name?: string | null } | null | undefined;
  user: { id?: string; email?: string | null; name?: string | null } | null | undefined;
  donations?: unknown[];
  events?: unknown[];
  volunteers?: unknown[];
  team?: Array<Record<string, unknown>>;
  suppressSurfaceHeaderChrome?: boolean;
  /** When set, Phil sends `sourceContext.program_workspace` on every turn for snapshot biasing. */
  programWorkspaceProgramId?: string | null;
  /** Hosting window's nav accent; tints the surface wash (null = brand gold). */
  surfaceAccentHex?: string | null;
  /** Rendered directly above the composer (e.g. the dock's autonomy control). */
  composerTopAccessory?: ReactNode;
}) {
  const sensor = useAccountSensor(nonprofit, { donations, events, volunteers, team });
  const [showSettings, setShowSettings] = useState(false);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [memoryConsoleOpen, setMemoryConsoleOpen] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);
  const [isStacked, setIsStacked] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1180 : false,
  );
  const [hasPendingOnboarding, setHasPendingOnboarding] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.localStorage.getItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY));
  });

  const canvasContextRef = useRef<PhilCanvasContext | null>(null);

  const programWorkspaceSticky = usePhilProgramWorkspaceSticky(
    programWorkspaceProgramId,
    nonprofit?.id,
  );

  const logic = usePhilViewLogic(nonprofit, user, { stickySourceContext: programWorkspaceSticky });

  const {
    activeConversationId,
    setActiveConversationId,
    attachment,
    setAttachment,
    fileInputRef,
    scrollRef,
    textareaRef,
    handleFileChange,
    handleSend,
    handleUndoLastTurn,
    handleRewindFromMessage,
    isReadOnlySharedThread,
    wrappedSetInput,
    lastDomain,
    setLastDomain,
    conversations,
    setConversations,
    persistMessages,
    conversationSaveFailure,
    retryConversationSave,
    assistantRuntime,
    philBootstrapComplete,
    skipPhilTabDraftRestore,
    sendInFlightRef,
    skipNextConversationSwitchHydrationRef,
    setPhilWorkingConversationId,
    messagesRef,
  } = logic;

  useEffect(() => {
    const onResize = () => setIsStacked(window.innerWidth < 1180);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleEmptyStateSend = useCallback(
    (payload: StarterPayload, options?: { modeKey?: string | null }) => {
      const nextPrompt = typeof payload === 'string' ? payload : payload.prompt;
      const nextSourceContext = typeof payload === 'string' ? null : payload.sourceContext || null;
      const nextCanvasContext =
        typeof payload === 'string'
          ? canvasContextRef.current
          : payload.canvasContext || canvasContextRef.current;

      wrappedSetInput(nextPrompt);
      requestAnimationFrame(() => {
        handleSend({
          promptOverride: nextPrompt,
          sourceContext:
            nextSourceContext || nextCanvasContext?.activeCampaignId
              ? nextSourceContext || { jobId: 'campaign_launch' }
              : null,
          modeKey: options?.modeKey ?? undefined,
        });
      });
    },
    [handleSend, wrappedSetInput],
  );

  const handleQuickStartCard = useCallback(
    (card: QuickStartCard) => {
      // Drop the card's prompt into the composer as an editable draft and focus it
      // (mirrors the empty-state cards) rather than auto-sending, so the user can
      // tweak before sending. Program-workspace pinning still rides on the
      // session-level stickySourceContext applied at send time.
      wrappedSetInput(card.philPrompt);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const end = card.philPrompt.length;
        el.setSelectionRange(end, end);
      });
    },
    [wrappedSetInput, textareaRef],
  );

  const flushOnboardingFromStorage = useCallback(
    (payload: { prompt: string; sourceContext?: Record<string, unknown> | null }) => {
      handleEmptyStateSend(payload);
    },
    [handleEmptyStateSend],
  );

  const myTeamMembership = useMemo(
    () => team.find((member) => (member?.profile_id as string | undefined) === user?.id) ?? null,
    [team, user?.id],
  );

  const quickStartRankerInput = usePhilQuickStartRankerInput({
    nonprofit,
    userId: user?.id ?? null,
    teamLength: team.length,
    assistantRuntime,
  });

  const handleFirstRunOnboarding = useCallback(
    async (payload: PhilFirstRunOnboardingPayload) => {
      if (!user?.id || !nonprofit?.id) return;
      setSavingOnboarding(true);
      try {
        const prompt = await runWorkspaceSetupTurn(
          nonprofit,
          user.id,
          myTeamMembership?.id as string | undefined,
          payload,
        );
        try {
          localStorage.removeItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY);
        } catch {
          /* ignore */
        }
        setHasPendingOnboarding(false);
        handleEmptyStateSend({
          prompt,
          sourceContext: { jobId: 'new_user_onboarding' },
        });
      } finally {
        setSavingOnboarding(false);
      }
    },
    [handleEmptyStateSend, myTeamMembership, nonprofit, user?.id],
  );

  // The receipt door (DR-007), handed to the action bus: it runs outside React
  // and a gated action's refusal is the one receipt it leaves.
  const toast = useToast();
  const handleUiAction = useCallback(
    (action: PhilUiAction) =>
      executePhilUiAction(action, {
        toast,
        setInput: (value: string) => {
          wrappedSetInput(value);
        },
        sendPrompt: ({ prompt, sourceContext }) =>
          handleSend({
            promptOverride: prompt,
            sourceContext: sourceContext || null,
          }),
      }),
    [handleSend, toast, wrappedSetInput],
  );

  return (
    <div
      /* Scene-native, not light-pinned. This root carried
         data-phil-chrome-light="true" until 2026-08-11, which forced the whole
         panel to warm-paper light on every mount while the island sheet, the
         data-theme-keyed sub-components, and the glass tokens all flipped dark
         around it. Scene-native hands the panel the same morning/evening token
         set as the rest of the workspace (the frame mirrors data-ml-scene onto
         the document root, so this works inside the portaled island too). */
      data-scene-native="true"
      className={neutralSurface.surface}
      style={{
        display: 'flex',
        height: '100%',
        overflow: 'hidden',
        /* Plain neutral ground (2026-11-16). The tab-accent wash that sat here
           tinted Phil tan on every gold tab; philNeutralSurface republishes the
           zinc token set on this root instead. */
        background: 'var(--ml-color-bg-app, #ffffff)',
        color: 'var(--ml-color-text-primary, #1a1a17)',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <PhilMessagesRefBinder messagesRef={messagesRef} />
      <PhilStreamingIndexSync />
      <PhilScrollToBottomSync scrollRef={scrollRef} />
      <PhilTextareaAutosizeSync textareaRef={textareaRef} />
      <PhilWorkingConversationSync
        activeConversationId={activeConversationId}
        setPhilWorkingConversationId={setPhilWorkingConversationId}
      />
      <PhilOnboardingStorageMount handleEmptyStateSend={flushOnboardingFromStorage} />
      <PhilSetupLadderProgressMount nonprofitId={nonprofit?.id ?? null} />
      <PhilConnectorStreamArrivalMount isReadOnlySharedThread={isReadOnlySharedThread} />
      <PhilTabDraftMount
        nonprofitId={nonprofit?.id ?? null}
        userId={user?.id ?? null}
        philBootstrapComplete={philBootstrapComplete}
        skipPhilTabDraftRestore={skipPhilTabDraftRestore}
        wrappedSetInput={wrappedSetInput}
        activeConversationId={activeConversationId}
        setActiveConversationId={setActiveConversationId}
        lastDomain={lastDomain}
        setLastDomain={setLastDomain}
        conversations={conversations}
        setConversations={setConversations}
        persistMessages={persistMessages}
        sendInFlightRef={sendInFlightRef}
        skipNextConversationSwitchHydrationRef={skipNextConversationSwitchHydrationRef}
      />

      <PhilWorkspaceShell
        nonprofit={nonprofit}
        user={user}
        sensor={sensor}
        activeConversationId={activeConversationId}
        attachment={attachment}
        setAttachment={setAttachment}
        fileInputRef={fileInputRef}
        textareaRef={textareaRef}
        scrollRef={scrollRef}
        handleFileChange={handleFileChange}
        handleSend={handleSend}
        handleRewindFromMessage={handleRewindFromMessage}
        handleUndoLastTurn={handleUndoLastTurn}
        isReadOnlySharedThread={isReadOnlySharedThread}
        wrappedSetInput={wrappedSetInput}
        isStacked={isStacked}
        hasPendingOnboarding={hasPendingOnboarding}
        savingOnboarding={savingOnboarding}
        onFirstRunOnboarding={handleFirstRunOnboarding}
        onQuickStart={handleQuickStartCard}
        quickStartRankerInput={quickStartRankerInput}
        onOpenWorkspaceToolsMenu={() => setToolsMenuOpen(true)}
        handleUiAction={handleUiAction}
        canvasContextRef={canvasContextRef}
        activePhilModeKey={lastDomain}
        suppressSurfaceHeaderChrome={suppressSurfaceHeaderChrome}
        programWorkspaceProgramId={programWorkspaceProgramId}
        assistantRuntime={assistantRuntime}
        surfaceAccentHex={surfaceAccentHex}
        composerTopAccessory={
          conversationSaveFailure?.conversationId === activeConversationId ? (
            <>
              <PhilLiveVoiceErrorBanner
                message="This conversation was not saved."
                action={{ label: 'Retry', onClick: () => void retryConversationSave() }}
              />
              {composerTopAccessory}
            </>
          ) : (
            composerTopAccessory
          )
        }
      />

      {/*
       * No `AnimatePresence` wrapper around these two: each renders the `Modal`
       * primitive, which portals to `document.body` and owns its own presence.
       * An outer `AnimatePresence` around a portalling child is one of the ways
       * an exiting full-screen overlay gets stranded in the DOM, which is what
       * a user experiences as a frozen page.
       */}
      {toolsMenuOpen ? (
        <PhilWorkspaceToolsSheet
          isOpen={toolsMenuOpen}
          onClose={() => setToolsMenuOpen(false)}
          showDrafts={false}
          onPickActivity={() => setActivityModalOpen(true)}
          onPickDrafts={() => {}}
          onPickMemory={() => setMemoryConsoleOpen(true)}
          onPickSettings={() => setShowSettings(true)}
        />
      ) : null}

      {showSettings ? (
        <PhilSettings
          nonprofit={nonprofit}
          onClose={() => setShowSettings(false)}
          activeConversationId={activeConversationId}
        />
      ) : null}

      {activityModalOpen ? (
        <PhilKnowledgeHubMount
          isOpen={activityModalOpen}
          onClose={() => setActivityModalOpen(false)}
          nonprofitId={nonprofit?.id}
          team={team}
          initialTab="activity"
        />
      ) : null}

      {memoryConsoleOpen ? (
        <PhilKnowledgeHubMount
          key="phil-knowledge-hub"
          isOpen={memoryConsoleOpen}
          onClose={() => setMemoryConsoleOpen(false)}
          nonprofitId={nonprofit?.id}
          team={team}
          initialTab="memories"
        />
      ) : null}
    </div>
  );
}
