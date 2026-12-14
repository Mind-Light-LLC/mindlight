import {
  Suspense,
  lazy,
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { PhilInputArea } from './PhilInputArea';
import type { PhilWorkspaceShellProps } from '../philWorkspaceShellTypes';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';
import type { PhilUiAction } from '../runtime/philEnvelope';
import {
  usePhilInput,
  usePhilIsQueueProcessing,
  usePhilIsTyping,
  usePhilQueueLength,
} from '../contexts/PhilStateContext';
import {
  usePhilLiveVoiceContext,
  type PhilLiveVoiceControllerValue,
} from '../contexts/PhilLiveVoiceContext';
import { isPhilXaiVoiceFeatureEnabled as isPhilSovereignVoiceEnabled } from '../constants/philVoice';
import { usePhilVoiceEntitlement } from '../hooks/usePhilVoiceEntitlement';
import { usePhilVoiceInput } from '../hooks/usePhilVoiceInput';
import { primeVoiceAudioFromGesture } from '../voice/voiceGestureAudioUnlock';
import type { PhilVoiceNoticeKind } from './PhilComposerVoiceAffordance';

const LazyPhilIslandLiveVoiceController = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load standalone live voice controller out of eager shell chunk
  import('./island-dock/PhilIslandLiveVoiceController').then((m) => ({
    default: m.PhilIslandLiveVoiceController,
  })),
);

const LazyPhilLiveVoiceCallStrip = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load live voice call strip only when call starts
  import('./PhilLiveVoiceCallStrip').then((m) => ({ default: m.PhilLiveVoiceCallStrip })),
);

type PhilCanvasSelections = ReturnType<
  typeof import('../hooks/usePhilCanvas').usePhilCanvas
>['activeSelections'];

export function PhilWorkspaceInputStrip({
  wrappedSetInput,
  attachment,
  setAttachment,
  fileInputRef,
  textareaRef,
  handleFileChange,
  handlePrimarySend,
  isReadOnlySharedThread,
  activeSelections,
  nonprofitId,
  activeConversationId,
  activePhilModeKey,
  lastUserMessageText,
  composerFollowUp = false,
  campaignComposerGuidance = false,
  clarifyQuestions = null,
  onExecuteUiAction = null,
}: {
  wrappedSetInput: (update: SetStateAction<string>) => void;
  attachment: File | null;
  setAttachment: Dispatch<SetStateAction<File | null>>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  handleFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  handlePrimarySend: PhilWorkspaceShellProps['handleSend'];
  isReadOnlySharedThread: boolean;
  activeSelections: PhilCanvasSelections;
  nonprofitId: string | undefined;
  activeConversationId: string | null;
  activePhilModeKey: PhilWorkspaceShellProps['activePhilModeKey'];
  lastUserMessageText: string | null;
  composerFollowUp?: boolean;
  campaignComposerGuidance?: boolean;
  clarifyQuestions?: PhilClarifyQuestion[] | null;
  onExecuteUiAction?: ((action: PhilUiAction) => void | Promise<void>) | null;
}) {
  const input = usePhilInput();
  const isTyping = usePhilIsTyping();
  const isQueueProcessing = usePhilIsQueueProcessing();
  const queueLength = usePhilQueueLength();
  const sharedVoice = usePhilLiveVoiceContext();
  const { voiceEntitled } = usePhilVoiceEntitlement();
  const [voiceNotice, setVoiceNotice] = useState<PhilVoiceNoticeKind>(null);
  const [standaloneVoice, setStandaloneVoice] = useState<PhilLiveVoiceControllerValue | null>(null);
  const standalonePendingStartRef = useRef(false);

  const orgLiveVoiceEnabled = useOrgFeatureFlag('phil.live_voice', nonprofitId);
  const localSovereignVoiceEnabled = orgLiveVoiceEnabled || isPhilSovereignVoiceEnabled();
  const shouldMountStandaloneController = !sharedVoice && localSovereignVoiceEnabled;
  const activeVoice = sharedVoice ?? (localSovereignVoiceEnabled ? standaloneVoice : null);
  const sovereignVoiceEnabled = sharedVoice
    ? sharedVoice.sovereignVoiceEnabled
    : localSovereignVoiceEnabled;
  const effectiveVoiceEntitled = activeVoice ? activeVoice.voiceEntitled : voiceEntitled;

  const consumeStandalonePendingStart = useCallback(() => {
    const staged = standalonePendingStartRef.current;
    standalonePendingStartRef.current = false;
    return staged;
  }, []);

  const appendVoiceTranscript = useCallback(
    (text: string) => {
      wrappedSetInput((prev) => {
        const t = text.trim();
        if (!t) return prev;
        const base = prev.trim();
        return base ? `${base} ${t}` : t;
      });
    },
    [wrappedSetInput],
  );

  const composerLocked = isReadOnlySharedThread || isTyping || isQueueProcessing;
  const { isListening, toggleListening } = usePhilVoiceInput(appendVoiceTranscript, {
    disabled: composerLocked || !sovereignVoiceEnabled,
    voiceEntitled: effectiveVoiceEntitled,
    onTeaserAttempt: () => setVoiceNotice('tier'),
    onUnsupportedBrowser: () => setVoiceNotice('browser'),
  });

  const onLiveVoiceClick = useCallback(() => {
    if (!sovereignVoiceEnabled) return;
    primeVoiceAudioFromGesture();
    if (activeVoice) {
      activeVoice.onLiveVoiceClick();
      return;
    }
    if (!effectiveVoiceEntitled) {
      setVoiceNotice('tier');
      return;
    }
    standalonePendingStartRef.current = true;
  }, [activeVoice, effectiveVoiceEntitled, sovereignVoiceEnabled]);

  const dismissNotice = useCallback(() => {
    activeVoice?.dismissNotice();
    setVoiceNotice(null);
  }, [activeVoice]);

  const isLive = Boolean(activeVoice?.isLive);
  const isConnecting = Boolean(activeVoice?.isConnecting);
  const effectiveNotice = activeVoice?.notice ?? voiceNotice;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {shouldMountStandaloneController ? (
        <Suspense fallback={null}>
          <LazyPhilIslandLiveVoiceController
            nonprofitId={nonprofitId}
            activeConversationId={activeConversationId}
            pageContext={activePhilModeKey ?? null}
            sheetOpen={true}
            consumePendingStart={consumeStandalonePendingStart}
            onControllerChange={setStandaloneVoice}
          />
        </Suspense>
      ) : null}
      {activeVoice && (isLive || isConnecting) ? (
        <Suspense fallback={null}>
          <LazyPhilLiveVoiceCallStrip
            callStage={isConnecting ? 'connecting' : activeVoice.callStage}
            isMuted={activeVoice.isMuted}
            userTranscript={activeVoice.userTranscript}
            assistantTranscript={activeVoice.assistantTranscript}
            onToggleMute={activeVoice.toggleMute}
            onStopLive={activeVoice.stopLive}
          />
        </Suspense>
      ) : null}
      <PhilInputArea
        campaignComposerGuidance={campaignComposerGuidance}
        input={input}
        setInput={wrappedSetInput}
        attachment={attachment}
        setAttachment={setAttachment}
        isTyping={isTyping}
        handleSend={handlePrimarySend}
        fileInputRef={fileInputRef}
        textareaRef={textareaRef}
        handleFileChange={handleFileChange}
        isQueueProcessing={isQueueProcessing}
        queueLength={queueLength}
        activeSelections={activeSelections}
        readOnly={isReadOnlySharedThread}
        nonprofitId={nonprofitId}
        activePhilModeKey={activePhilModeKey}
        lastUserMessageText={lastUserMessageText}
        composerFollowUp={composerFollowUp}
        clarifyQuestions={clarifyQuestions}
        onExecuteUiAction={onExecuteUiAction}
        voiceComposer={
          sovereignVoiceEnabled
            ? {
                isListening,
                onMicClick: toggleListening,
                notice: effectiveNotice,
                onDismissNotice: dismissNotice,
                liveVoice: {
                  show: effectiveVoiceEntitled,
                  isLive,
                  isConnecting,
                  persona: 'phil',
                  onLiveClick: onLiveVoiceClick,
                },
                liveVoiceError: activeVoice?.liveError ?? null,
              }
            : undefined
        }
      />
    </div>
  );
}
