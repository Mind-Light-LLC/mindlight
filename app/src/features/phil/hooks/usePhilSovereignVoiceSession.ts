import { useCallback, useEffect, useRef, useState } from 'react';
import { mintPhilVoiceSession } from '@api';
import * as philVoiceConstants from '../constants/philVoice';
import type { VoicePersona, VoiceRelayState } from '../voice/voiceProtocol';
import type { PhilSovereignLiveStatus, PhilVoiceCallStage } from '../voice/voiceSessionHelpers';
import type { ActiveVoiceTransport } from '../voice/voiceTransportSession';
import type { PhilVoicePlaybackScheduler } from '../voice/xaiPlaybackScheduler';
import {
  computeCallStage,
  createInitialVoiceFrameContext,
  TOKEN_MISMATCH_CLOSE_CODE,
  type UsePhilSovereignVoiceSessionArgs,
} from './philVoiceSessionState';

void Object.keys(philVoiceConstants);

export type { PhilSovereignLiveStatus, PhilVoiceCallStage, UsePhilSovereignVoiceSessionArgs };

export function usePhilSovereignVoiceSession({
  nonprofitId,
  voiceEntitled,
  featureEnabled,
  voiceConsentGranted,
  conversationId,
  voicePersona,
  pageContext,
  pageEntityId,
  onTeaserAttempt,
  onPhilFrame,
  onUserUtteranceFinal,
  onAssistantReplyStream,
  onAssistantTurnResult,
}: UsePhilSovereignVoiceSessionArgs) {
  const lockedVoicePersona: VoicePersona | undefined = voicePersona ? 'phil' : undefined;
  const [liveStatus, setLiveStatus] = useState<PhilSovereignLiveStatus>('idle');
  const [relayState, setRelayState] = useState<VoiceRelayState>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [boundConversationId, setBoundConversationId] = useState<string | null>(null);
  const [userTranscript, setUserTranscript] = useState('');
  const [assistantTranscript, setAssistantTranscript] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isThinking, setIsThinking] = useState(false);

  const transportRef = useRef<ActiveVoiceTransport | null>(null);
  const playbackRef = useRef<PhilVoicePlaybackScheduler | null>(null);
  const voicePersonaRef = useRef(lockedVoicePersona);
  voicePersonaRef.current = lockedVoicePersona;
  const sentVoicePersonaRef = useRef<VoicePersona | undefined>(undefined);
  const pageContextRef = useRef<string | null>(pageContext?.trim() || null);
  pageContextRef.current = pageContext?.trim() || null;
  const pageEntityIdRef = useRef<string | null>(pageEntityId?.trim() || null);
  pageEntityIdRef.current = pageEntityId?.trim() || null;
  const sentContextKeyRef = useRef<string | null>(null);
  const isMutedRef = useRef(false);
  const stopInFlightRef = useRef(false);

  const callbacks = {
    onPhilFrame,
    onUserUtteranceFinal,
    onAssistantReplyStream,
    onAssistantTurnResult,
  };
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const sessionCtxRef = useRef(createInitialVoiceFrameContext());

  const resetSessionState = useCallback(() => {
    const ctx = sessionCtxRef.current;
    ctx.finalUtterances = [];
    ctx.partialUtterances.clear();
    ctx.hasAssistantReplied = false;
    ctx.assistantTranscript = '';
    ctx.activeReplyTurnId = null;
    isMutedRef.current = false;
    setUserTranscript('');
    setAssistantTranscript('');
    setIsThinking(false);
    setIsMuted(false);
  }, []);

  const stopLive = useCallback(async () => {
    if (stopInFlightRef.current) return;
    stopInFlightRef.current = true;
    try {
      playbackRef.current?.cancelPlayback();
      const transport = transportRef.current;
      transportRef.current = null;
      sentVoicePersonaRef.current = undefined;
      sentContextKeyRef.current = null;
      transport?.stop();
      await playbackRef.current?.close();
      playbackRef.current = null;
      resetSessionState();
      sessionCtxRef.current.lastServerError = null;
      setRelayState('idle');
      setLiveStatus('idle');
      setLiveError(null);
    } finally {
      stopInFlightRef.current = false;
    }
  }, [resetSessionState]);

  const handleServerClose = useCallback(
    async (code?: number) => {
      transportRef.current = null;
      sentVoicePersonaRef.current = undefined;
      sentContextKeyRef.current = null;
      if (code === TOKEN_MISMATCH_CLOSE_CODE) {
        playbackRef.current?.cancelPlayback();
        await playbackRef.current?.close();
        playbackRef.current = null;
        setIsThinking(false);
        setRelayState('error');
        setLiveStatus('error');
        setLiveError(
          sessionCtxRef.current.lastServerError ?? 'Voice session authentication failed',
        );
        return;
      }
      await stopLive();
    },
    [stopLive],
  );

  const frameHandlerRef = useRef<
    typeof import('../voice/voiceSessionHelpers').applyVoiceServerTextFrame | null
  >(null);

  const handleTextFrame = useCallback((raw: string) => {
    frameHandlerRef.current?.(raw, sessionCtxRef.current, {
      setBoundConversationId,
      setRelayState,
      setIsThinking,
      setUserTranscript,
      setAssistantTranscript,
      setLiveError,
      cancelPlayback: () => playbackRef.current?.cancelPlayback(),
      onPhilFrame: callbacksRef.current.onPhilFrame,
      onUserUtteranceFinal: callbacksRef.current.onUserUtteranceFinal,
      onAssistantReplyStream: callbacksRef.current.onAssistantReplyStream,
      onAssistantTurnResult: callbacksRef.current.onAssistantTurnResult,
    });
  }, []);

  const bargeIn = useCallback(() => {
    setIsThinking(false);
    playbackRef.current?.cancelPlayback();
    transportRef.current?.sendBargeIn();
  }, []);

  const toggleMute = useCallback(() => {
    const next = !isMutedRef.current;
    isMutedRef.current = next;
    setIsMuted(next);
    transportRef.current?.setMuted(next);
  }, []);

  const startLive = useCallback(
    async (overrideConversationId?: string, consentGrantedOverride?: boolean) => {
      setLiveError(null);
      sessionCtxRef.current.lastServerError = null;
      if (!featureEnabled) return;
      if (!voiceEntitled) {
        onTeaserAttempt?.();
        return;
      }
      const hasConsent =
        Boolean(consentGrantedOverride) ||
        voiceConsentGranted ||
        philVoiceConstants.readPhilVoiceConsentFromStorage();
      if (!hasConsent) return;
      if (!nonprofitId) {
        setLiveError('Select a workspace first.');
        setLiveStatus('error');
        return;
      }

      resetSessionState();
      setLiveStatus('connecting');
      setRelayState('connecting');

      const effectiveConversationId =
        typeof overrideConversationId === 'string' && overrideConversationId.length > 0
          ? overrideConversationId
          : conversationId;

      try {
        const [
          { openVoiceTransportSession },
          { PhilVoicePlaybackScheduler: PlaybackScheduler },
          { applyVoiceServerTextFrame, resolveConversationUuid },
          { resolveSovereignRealtimeUrl },
        ] = await Promise.all([
          // eslint-disable-next-line no-restricted-syntax -- lazy-load WebSocket/PCM capture runtime on call start
          import('../voice/voiceTransportSession'),
          // eslint-disable-next-line no-restricted-syntax -- lazy-load WebAudio playback scheduler on call start
          import('../voice/xaiPlaybackScheduler'),
          // eslint-disable-next-line no-restricted-syntax -- lazy-load voice frame helpers on call start
          import('../voice/voiceSessionHelpers'),
          // eslint-disable-next-line no-restricted-syntax -- lazy-load voice protocol parser on call start
          import('../voice/voiceProtocol'),
        ]);
        frameHandlerRef.current = applyVoiceServerTextFrame;

        const minted = await mintPhilVoiceSession({
          nonprofitId,
          conversationId: resolveConversationUuid(effectiveConversationId),
        });
        const url = resolveSovereignRealtimeUrl(minted.relayUrl);
        setBoundConversationId(minted.conversationId);

        const playback = new PlaybackScheduler();
        await playback.ensureContext();
        playbackRef.current = playback;
        playback.resetSchedule();

        const initialPersona = voicePersonaRef.current;
        sentVoicePersonaRef.current = initialPersona;
        const initialPageContext = pageContextRef.current;
        const initialPageEntityId = pageEntityIdRef.current;
        sentContextKeyRef.current = `${initialPageContext ?? ''}::${initialPageEntityId ?? ''}`;

        transportRef.current = await openVoiceTransportSession({
          url,
          pass: minted.pass,
          accessToken: minted.accessToken,
          languageCode: 'en-US',
          voicePersona: initialPersona,
          initialMuted: isMutedRef.current,
          pageContext: initialPageContext,
          pageEntityId: initialPageEntityId,
          onAudioBuffer: (buf) => playbackRef.current?.enqueuePcm16Buffer(buf),
          onTextFrame: handleTextFrame,
          onSocketError: () => {
            setIsThinking(false);
            setLiveError('Voice connection error');
            setLiveStatus('error');
            setRelayState('error');
          },
          onServerClose: (code) => void handleServerClose(code),
        });
        setLiveStatus('live');
      } catch (e) {
        transportRef.current?.stop();
        transportRef.current = null;
        sentVoicePersonaRef.current = undefined;
        sentContextKeyRef.current = null;
        await playbackRef.current?.close();
        playbackRef.current = null;
        setIsThinking(false);
        setRelayState('error');
        setLiveStatus('error');
        setLiveError(e instanceof Error ? e.message : 'Voice failed to start');
      }
    },
    [
      conversationId,
      featureEnabled,
      handleServerClose,
      handleTextFrame,
      nonprofitId,
      onTeaserAttempt,
      resetSessionState,
      voiceConsentGranted,
      voiceEntitled,
    ],
  );

  useEffect(() => {
    if (
      liveStatus !== 'live' ||
      !lockedVoicePersona ||
      sentVoicePersonaRef.current === lockedVoicePersona
    ) {
      return;
    }
    sentVoicePersonaRef.current = lockedVoicePersona;
    transportRef.current?.setVoicePersona(lockedVoicePersona);
  }, [liveStatus, lockedVoicePersona]);

  useEffect(() => {
    if (liveStatus !== 'live') return;
    const normalizedContext = pageContext?.trim() || null;
    const normalizedEntityId = pageEntityId?.trim() || null;
    const nextKey = `${normalizedContext ?? ''}::${normalizedEntityId ?? ''}`;
    if (sentContextKeyRef.current === nextKey) return;
    sentContextKeyRef.current = nextKey;
    transportRef.current?.sendContext(normalizedContext, normalizedEntityId);
  }, [liveStatus, pageContext, pageEntityId]);

  useEffect(() => () => void stopLive(), [stopLive]);

  const toggleLive = useCallback(
    async (overrideConversationId?: string, consentGrantedOverride?: boolean) =>
      liveStatus === 'live' || liveStatus === 'connecting'
        ? stopLive()
        : startLive(overrideConversationId, consentGrantedOverride),
    [liveStatus, startLive, stopLive],
  );

  return {
    liveStatus,
    relayState,
    callStage: computeCallStage(liveStatus, relayState, isThinking, isMuted),
    isMuted,
    toggleMute,
    liveError,
    boundConversationId,
    userTranscript,
    assistantTranscript,
    startLive,
    toggleLive,
    stopLive,
    bargeIn,
    isLive: liveStatus === 'live',
    isConnecting: liveStatus === 'connecting',
  };
}
