import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { PhilVoiceNoticeKind } from '../PhilComposerVoiceAffordance';
import {
  useOptionalPhilHydrationRef,
  usePhilMessagesSetter,
} from '../../contexts/PhilStateContext';
import type { PhilLiveVoiceControllerValue } from '../../contexts/PhilLiveVoiceContext';
import { usePhilSovereignVoiceSession } from '../../hooks/usePhilSovereignVoiceSession';
import { usePhilVoiceConsent } from '../../hooks/usePhilVoiceConsent';
import { usePhilVoiceEntitlement } from '../../hooks/usePhilVoiceEntitlement';
import { usePhilVoicePersona } from '../../hooks/usePhilVoicePersona';
import { usePhilVoiceThreadSync } from '../../hooks/usePhilVoiceThreadSync';
import type { VoicePersona } from '../../voice/voiceProtocol';
import { primeVoiceAudioFromGesture } from '../../voice/voiceGestureAudioUnlock';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ensureUuid(conversationId: string | null): string {
  const trimmed = conversationId?.trim() ?? '';
  return trimmed && UUID_RE.test(trimmed) ? trimmed : crypto.randomUUID();
}

const LazyPhilVoiceConsentModal = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load voice consent modal only when opened
  import('../PhilVoiceConsentModal').then((m) => ({ default: m.PhilVoiceConsentModal })),
);

export interface PhilIslandLiveVoiceControllerProps {
  nonprofitId: string | undefined;
  activeConversationId: string | null;
  pageContext?: string | null;
  pageEntityId?: string | null;
  sheetOpen?: boolean;
  onSheetOpenChange?: (open: boolean) => void;
  onConversationIdChange?: (id: string) => void;
  consumePendingStart: () => boolean;
  onControllerChange: (value: PhilLiveVoiceControllerValue | null) => void;
}

export function PhilIslandLiveVoiceController({
  nonprofitId,
  activeConversationId,
  pageContext = null,
  pageEntityId = null,
  sheetOpen = false,
  onSheetOpenChange,
  onConversationIdChange,
  consumePendingStart,
  onControllerChange,
}: PhilIslandLiveVoiceControllerProps) {
  const ws = useWorkspace() as { allowedTabs?: string[] | null; nonprofitId?: string };
  const hydrationRef = useOptionalPhilHydrationRef();
  const setMessages = usePhilMessagesSetter();
  const { voiceEntitled } = usePhilVoiceEntitlement();
  const { voicePersona, setVoicePersona } = usePhilVoicePersona();
  const {
    voiceConsentGranted,
    consentModalOpen,
    openConsentModal,
    dismissConsentModal,
    grantVoiceConsent,
  } = usePhilVoiceConsent();
  const baseThreadSync = usePhilVoiceThreadSync();
  const [notice, setNotice] = useState<PhilVoiceNoticeKind>(null);

  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const boundConversationIdRef = useRef<string | null>(null);
  const sheetOpenRef = useRef<boolean>(sheetOpen);
  sheetOpenRef.current = sheetOpen;
  const onSheetOpenChangeRef = useRef(onSheetOpenChange);
  onSheetOpenChangeRef.current = onSheetOpenChange;
  const onConversationIdChangeRef = useRef(onConversationIdChange);
  onConversationIdChangeRef.current = onConversationIdChange;
  const allowedTabsRef = useRef<string[] | null | undefined>(ws.allowedTabs);
  allowedTabsRef.current = ws.allowedTabs;
  const resolvedNonprofitIdRef = useRef<string>(nonprofitId || ws.nonprofitId || '');
  resolvedNonprofitIdRef.current = nonprofitId || ws.nonprofitId || '';
  const onControllerChangeRef = useRef(onControllerChange);
  onControllerChangeRef.current = onControllerChange;

  const markHydrated = useCallback(
    (cid?: string | null) => {
      const resolved = cid ?? boundConversationIdRef.current ?? activeConversationIdRef.current;
      if (resolved && hydrationRef) {
        hydrationRef.current = { hasHydrated: true, hydratedConversationId: resolved };
      }
    },
    [hydrationRef],
  );

  const onUserUtteranceFinal = useCallback(
    (utterance: { utteranceId: string; text: string }) => {
      baseThreadSync.onUserUtteranceFinal(utterance);
      markHydrated();
    },
    [baseThreadSync, markHydrated],
  );

  const onAssistantReplyStream = useCallback(
    (turn: { turnId: string; text: string }) => {
      baseThreadSync.onAssistantReplyStream(turn);
      markHydrated();
    },
    [baseThreadSync, markHydrated],
  );

  const onAssistantTurnResult = useCallback(
    async (turn: { turnId: string; payload: Record<string, unknown> }) => {
      let needsSheetReview = false;
      let didNavigate = false;
      await baseThreadSync.onAssistantTurnResult(turn, async ({ payload, extracted }) => {
        // eslint-disable-next-line no-restricted-syntax -- lazy-load live voice screen choreography only on turn completion
        const { executeVoiceTurnChoreography } = await import('./philVoiceScreenChoreography');
        const outcome = await executeVoiceTurnChoreography({
          turnId: turn.turnId,
          payload,
          extracted,
          nonprofitId: resolvedNonprofitIdRef.current,
          conversationId: boundConversationIdRef.current ?? activeConversationIdRef.current,
          allowedTabs: allowedTabsRef.current,
        });
        needsSheetReview = outcome.needsSheetReview;
        didNavigate = outcome.didNavigate;
        return {
          ...(outcome.lamExecution !== undefined ? { lamExecution: outcome.lamExecution } : {}),
          ...(outcome.uiActions !== undefined ? { uiActions: outcome.uiActions } : {}),
        };
      });

      const resolvedConversationId =
        boundConversationIdRef.current ?? activeConversationIdRef.current;
      if (resolvedConversationId && resolvedConversationId !== activeConversationIdRef.current) {
        activeConversationIdRef.current = resolvedConversationId;
        onConversationIdChangeRef.current?.(resolvedConversationId);
      }
      markHydrated(resolvedConversationId);

      if (needsSheetReview) {
        if (!sheetOpenRef.current) {
          onSheetOpenChangeRef.current?.(true);
        }
      } else if (didNavigate && sheetOpenRef.current) {
        onSheetOpenChangeRef.current?.(false);
      }
    },
    [baseThreadSync, markHydrated],
  );

  const {
    liveError,
    boundConversationId,
    callStage = 'listening',
    isMuted = false,
    toggleMute,
    userTranscript = '',
    assistantTranscript = '',
    toggleLive,
    stopLive,
    isLive,
    isConnecting,
  } = usePhilSovereignVoiceSession({
    nonprofitId,
    voiceEntitled,
    featureEnabled: true,
    voiceConsentGranted,
    conversationId: activeConversationId,
    voicePersona,
    pageContext,
    pageEntityId,
    onTeaserAttempt: () => setNotice('tier'),
    onUserUtteranceFinal,
    onAssistantReplyStream,
    onAssistantTurnResult,
    syncVoiceRecapToThread: true,
  });
  boundConversationIdRef.current = boundConversationId;

  const ensureVoiceConversationId = useCallback((): string => {
    const current = activeConversationIdRef.current;
    const resolved = ensureUuid(current);
    if (resolved !== current) {
      if (onConversationIdChange) {
        setMessages([]);
        onConversationIdChange(resolved);
      }
      activeConversationIdRef.current = resolved;
      markHydrated(resolved);
    }
    return resolved;
  }, [markHydrated, onConversationIdChange, setMessages]);

  const actionsRef = useRef({
    onLiveVoiceClick: () => {},
    toggleMute: () => {},
    stopLive: () => {},
    setVoicePersona: (_persona: VoicePersona) => {},
    togglePersona: () => {},
    dismissNotice: () => {},
  });

  actionsRef.current = {
    onLiveVoiceClick: () => {
      primeVoiceAudioFromGesture();
      if (isLive || isConnecting) {
        void toggleLive();
        return;
      }
      if (!voiceEntitled) {
        setNotice('tier');
        return;
      }
      if (!voiceConsentGranted) {
        openConsentModal();
        return;
      }
      const targetConversationId = ensureVoiceConversationId();
      void toggleLive(targetConversationId);
    },
    toggleMute,
    stopLive: () => {
      void stopLive();
    },
    setVoicePersona,
    togglePersona: () => {
      setVoicePersona('phil');
    },
    dismissNotice: () => setNotice(null),
  };

  const stableOnLiveVoiceClick = useCallback(() => actionsRef.current.onLiveVoiceClick(), []);
  const stableToggleMute = useCallback(() => actionsRef.current.toggleMute(), []);
  const stableStopLive = useCallback(() => actionsRef.current.stopLive(), []);
  const stableSetVoicePersona = useCallback(
    (persona: VoicePersona) => actionsRef.current.setVoicePersona(persona),
    [],
  );
  const stableTogglePersona = useCallback(() => actionsRef.current.togglePersona(), []);
  const stableDismissNotice = useCallback(() => actionsRef.current.dismissNotice(), []);

  useEffect(() => {
    if (consumePendingStart()) {
      actionsRef.current.onLiveVoiceClick();
    }
  }, [consumePendingStart]);

  const resolvedStage = isConnecting ? 'connecting' : callStage;

  const controllerValue = useMemo<PhilLiveVoiceControllerValue>(
    () => ({
      sovereignVoiceEnabled: true,
      voiceEntitled,
      isLive,
      isConnecting,
      callStage: resolvedStage,
      isMuted,
      liveError,
      userTranscript,
      assistantTranscript,
      voicePersona,
      setVoicePersona: stableSetVoicePersona,
      togglePersona: stableTogglePersona,
      onLiveVoiceClick: stableOnLiveVoiceClick,
      toggleMute: stableToggleMute,
      stopLive: stableStopLive,
      notice,
      dismissNotice: stableDismissNotice,
    }),
    [
      assistantTranscript,
      isConnecting,
      isLive,
      isMuted,
      liveError,
      notice,
      resolvedStage,
      stableDismissNotice,
      stableOnLiveVoiceClick,
      stableSetVoicePersona,
      stableStopLive,
      stableToggleMute,
      stableTogglePersona,
      userTranscript,
      voiceEntitled,
      voicePersona,
    ],
  );

  useEffect(() => {
    onControllerChangeRef.current(controllerValue);
  }, [controllerValue]);

  useEffect(() => () => onControllerChangeRef.current(null), []);

  if (!consentModalOpen) return null;

  return (
    <Suspense fallback={null}>
      <LazyPhilVoiceConsentModal
        open={consentModalOpen}
        onConfirm={() => {
          primeVoiceAudioFromGesture();
          grantVoiceConsent();
          const targetConversationId = ensureVoiceConversationId();
          void toggleLive(targetConversationId, true);
        }}
        onDismiss={dismissConsentModal}
      />
    </Suspense>
  );
}
