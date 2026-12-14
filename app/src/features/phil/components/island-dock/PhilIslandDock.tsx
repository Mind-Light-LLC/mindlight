import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import PhilView from '../../PhilView';
import { PhilIslandSheetHead } from './PhilIslandSheetHead';
import { resolveConversationSidebarTitle } from '../../utils/conversationDisplayTitle';
import { PhilHostWorkspaceProvider } from '../../contexts/PhilHostWorkspaceContext';
import {
  PhilFirstTurnProvider,
  type PhilFirstTurnPayload,
} from '../../contexts/PhilFirstTurnContext';
import {
  PhilLiveVoiceProvider,
  type PhilLiveVoiceControllerValue,
} from '../../contexts/PhilLiveVoiceContext';
import { accentForTab } from '../../shell/navigation';
import {
  rootWorkspaceTabId,
  workspaceTabEntityId,
} from '../workspace-chat-dock/workspaceChatDockModel';
import { PHIL_CAPABILITY_INDEX } from '../../runtime/philManifest.generated';
import { setOrgPhilVoiceBeaconOverride } from '../../constants/philVoice';
import { storePhilHandoff } from '../../hooks/philHandoff';
import { stagePhilFileHandoff } from '../../hooks/philFileHandoff';
import { primeVoiceAudioFromGesture } from '../../voice/voiceGestureAudioUnlock';
import { PhilPillBar, type PhilPillBarLiveVoiceProps } from '../pill-bar/PhilPillBar';
import { useWorkspaceAiModeRuntime } from '@lib/workspaceAiModeRuntime';
import { pillBarChip, pillBarPlaceholder } from '../pill-bar/pillBarCopy';
import { useActiveWorkspacePlaceholder } from '../pill-bar/useActiveWorkspacePlaceholder';
import { IslandVoiceTranscript } from './IslandVoiceTranscript';
import { orbStatusLine, usePhilOrbState } from './philOrbState';
import { useOrbReaction } from './useOrbReaction';
import { usePhilIslandVoiceArming } from './usePhilIslandVoiceArming';
import styles from './islandDock.module.css';

const LazyPhilIslandLiveVoiceController = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load live voice controller only when orgLiveVoice is on
  import('./PhilIslandLiveVoiceController').then((m) => ({
    default: m.PhilIslandLiveVoiceController,
  })),
);

const VOICE_SKILLS = PHIL_CAPABILITY_INDEX.map(({ name, label }) => ({ name, label }));

export interface PhilIslandDockProps {
  nonprofit: { id: string; name?: string | null };
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  /** Active dashboard tab id (may carry suffixes like `grants:<id>`). */
  tabId: string;
  /** Ambient scene for the island's own glass; defaults to morning. */
  scene?: 'morning' | 'evening';
  /** Count of actions parked on the human; turns the chip's orb amber. */
  attentionCount?: number;
  /** Hide the pill bar while keeping the sheet reachable. */
  hideCapsule?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the shared Chats history window when provided. */
  onOpenHistory?: () => void;
  /** When set, an empty thread restates the Org Record. */
  firstTurnRecord?: PhilFirstTurnPayload | null;
}

/**
 * Phil as an island: a floating bottom-center pill bar that expands into a
 * chat sheet. Typing and sending stores the text through the sessionStorage
 * handoff and raises the sheet on a new thread. When `phil.live_voice` is on,
 * two-way live voice runs inline inside `PhilPillBar` and shares its active
 * controller into the open sheet via `PhilLiveVoiceProvider`.
 */
export function PhilIslandDock({
  nonprofit,
  user,
  tabId,
  scene = 'morning',
  attentionCount = 0,
  hideCapsule = false,
  open,
  onOpenChange,
  onOpenHistory,
  firstTurnRecord = null,
}: PhilIslandDockProps) {
  const orbState = usePhilOrbState(attentionCount);
  const statusLine = orbStatusLine(orbState, scene, attentionCount);
  const { reaction, react } = useOrbReaction();
  const { conversations, activeConversationId, setActiveConversationId } = usePhilConversations();
  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const rootTab = rootWorkspaceTabId(tabId);
  const isTeamChat = rootTab === 'team-chat';
  const workspaceAccent = accentForTab(rootTab);

  useEffect(() => {
    if (!isTeamChat || typeof document === 'undefined') return undefined;
    document.documentElement.setAttribute('data-ml-chat-foot', 'true');
    return () => document.documentElement.removeAttribute('data-ml-chat-foot');
  }, [isTeamChat]);

  const shouldHideCapsule = hideCapsule || rootTab === 'phil' || rootTab === 'team';

  const conversationTitle = useMemo(() => {
    if (!activeConversationId) return null;
    const active = conversations.find((c) => c.id === activeConversationId);
    return active ? resolveConversationSidebarTitle(active) : null;
  }, [conversations, activeConversationId]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  const voice = usePhilIslandVoiceArming({ open, onOpenChange, skills: VOICE_SKILLS });
  const orgLiveVoice = useOrgFeatureFlag('phil.live_voice', nonprofit.id);
  setOrgPhilVoiceBeaconOverride(orgLiveVoice);
  useEffect(() => () => setOrgPhilVoiceBeaconOverride(false), []);

  const [liveVoiceController, setLiveVoiceController] =
    useState<PhilLiveVoiceControllerValue | null>(null);
  const pendingVoiceStartRef = useRef(false);

  const consumePendingVoiceStart = useCallback(() => {
    const staged = pendingVoiceStartRef.current;
    pendingVoiceStartRef.current = false;
    return staged;
  }, []);

  const launchLiveVoiceFromBar = useCallback(() => {
    primeVoiceAudioFromGesture();
    if (liveVoiceController) {
      liveVoiceController.onLiveVoiceClick();
      return;
    }
    pendingVoiceStartRef.current = true;
  }, [liveVoiceController]);

  const pillBarVoice = orgLiveVoice
    ? { available: true, isArmed: false, toggle: launchLiveVoiceFromBar }
    : { available: voice.available, isArmed: voice.isArmed, toggle: voice.toggle };

  const pillBarLiveVoice = useMemo<PhilPillBarLiveVoiceProps | null>(() => {
    if (!orgLiveVoice || !liveVoiceController) return null;
    return {
      isLive: liveVoiceController.isLive,
      isConnecting: liveVoiceController.isConnecting,
      callStage: liveVoiceController.callStage,
      isMuted: liveVoiceController.isMuted,
      liveError: liveVoiceController.liveError,
      userTranscript: liveVoiceController.userTranscript,
      assistantTranscript: liveVoiceController.assistantTranscript,
      persona: liveVoiceController.voicePersona,
      onSelectPersona: liveVoiceController.setVoicePersona,
      onToggleMute: liveVoiceController.toggleMute,
      onStopLive: liveVoiceController.stopLive,
    };
  }, [liveVoiceController, orgLiveVoice]);

  const handleOpenSheet = useCallback(() => {
    if (activeConversationIdRef.current) {
      storePhilHandoff({ conversationId: activeConversationIdRef.current });
    }
    onOpenChange(true);
  }, [onOpenChange]);

  const handleVoiceConversationIdChange = useCallback(
    (nextId: string) => {
      activeConversationIdRef.current = nextId;
      setActiveConversationId(nextId);
    },
    [setActiveConversationId],
  );

  const handleVoiceSheetOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        if (activeConversationIdRef.current) {
          storePhilHandoff({ conversationId: activeConversationIdRef.current });
        }
        onOpenChange(true);
        return;
      }
      onOpenChange(false);
    },
    [onOpenChange],
  );

  const handleBarSend = useCallback(
    (text: string, file: File | null) => {
      setActiveConversationId(null);
      if (file) stagePhilFileHandoff(file);
      if (text) storePhilHandoff({ prompt: text, submitImmediately: true });
      onOpenChange(true);
    },
    [onOpenChange, setActiveConversationId],
  );
  const aiMode = useWorkspaceAiModeRuntime(nonprofit.id);
  const workspacePlaceholder = useActiveWorkspacePlaceholder(rootTab);
  const placeholder = useMemo(
    () =>
      aiMode.customProviderLabel
        ? `Ask ${aiMode.customProviderLabel} about this workspace`
        : pillBarPlaceholder(rootTab, workspacePlaceholder),
    [aiMode.customProviderLabel, rootTab, workspacePlaceholder],
  );
  const hasThread = Boolean(activeConversationId) || conversations.length > 0;
  const chip = pillBarChip({ orbState, statusLine, attentionCount, hasThread });

  const sheetRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);

  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, close, true);
  useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = sheetRef.current
      ? (focusableWithin(sheetRef.current)[0] ?? null)
      : null;
  }, [open]);
  useFocusTrap(open, sheetRef, firstControlRef);

  return createPortal(
    <div
      className={styles.layer}
      data-isl-scene={scene}
      style={{ '--isl-workspace-accent': workspaceAccent } as React.CSSProperties}
    >
      {orgLiveVoice ? (
        <ModalDepthContext.Provider value={open ? depth + 1 : depth}>
          <Suspense fallback={null}>
            <LazyPhilIslandLiveVoiceController
              nonprofitId={nonprofit.id}
              activeConversationId={activeConversationId}
              pageContext={rootTab || null}
              pageEntityId={workspaceTabEntityId(tabId)}
              sheetOpen={open}
              onSheetOpenChange={handleVoiceSheetOpenChange}
              onConversationIdChange={handleVoiceConversationIdChange}
              consumePendingStart={consumePendingVoiceStart}
              onControllerChange={setLiveVoiceController}
            />
          </Suspense>
        </ModalDepthContext.Provider>
      ) : null}

      {!shouldHideCapsule ? (
        <PhilPillBar
          hidden={open}
          footClaimed={isTeamChat}
          chip={chip}
          reaction={reaction}
          placeholder={placeholder}
          voice={pillBarVoice}
          liveVoice={pillBarLiveVoice}
          onOpen={handleOpenSheet}
          onSend={handleBarSend}
          onOrbReact={react}
        />
      ) : null}

      <IslandVoiceTranscript active={voice.isArmed} text={voice.interimTranscript} />

      {open ? (
        <ModalDepthContext.Provider value={depth + 1}>
          <button
            type="button"
            className={styles.scrim}
            style={{ zIndex: resolvedZIndex }}
            onClick={close}
            aria-label="Close Phil"
          />
          <div
            ref={sheetRef}
            className={styles.sheet}
            style={{ zIndex: resolvedZIndex + 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="Phil"
            tabIndex={-1}
            data-testid="phil-island-sheet"
          >
            <PhilIslandSheetHead
              conversationTitle={conversationTitle}
              organizationName={nonprofit.name ?? null}
              onOpenHistory={onOpenHistory}
              onClose={close}
            />
            <div className={styles.sheetBody}>
              <PhilLiveVoiceProvider value={orgLiveVoice ? liveVoiceController : null}>
                <PhilHostWorkspaceProvider
                  modeKey={rootTab || null}
                  entityId={workspaceTabEntityId(tabId)}
                  surfaceId={tabId || null}
                >
                  <PhilFirstTurnProvider value={firstTurnRecord}>
                    {/* Workspace write leash: Settings, Team. */}
                    <PhilView
                      nonprofit={nonprofit}
                      user={user}
                      suppressSurfaceHeaderChrome={true}
                    />
                  </PhilFirstTurnProvider>
                </PhilHostWorkspaceProvider>
              </PhilLiveVoiceProvider>
            </div>
          </div>
        </ModalDepthContext.Provider>
      ) : null}
    </div>,
    document.body,
  );
}
