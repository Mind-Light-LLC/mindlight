// @vitest-environment jsdom
import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PhilLiveVoiceProvider,
  type PhilLiveVoiceControllerValue,
} from '../contexts/PhilLiveVoiceContext';

const stripMocks = vi.hoisted(() => ({
  voiceEnabled: true,
  orgLiveVoiceEnabled: false,
  voiceEntitled: true,
  voiceConsentGranted: false,
  consentModalOpen: false,
  isLive: false,
  isConnecting: false,
  callStage: 'listening' as
    'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error',
  isMuted: false,
  userTranscript: '',
  assistantTranscript: '',
  openConsentModal: vi.fn(),
  dismissConsentModal: vi.fn(),
  grantVoiceConsent: vi.fn(),
  toggleLive: vi.fn(),
  stopLive: vi.fn(),
  toggleMute: vi.fn(),
  toggleListening: vi.fn(),
  setMessages: vi.fn(),
  primeGesture: vi.fn(),
  voiceInputDisabled: false,
  capturedTranscriptCb: null as ((text: string) => void) | null,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId?: string | null) =>
    key === 'phil.live_voice' && orgId === 'np-1' && stripMocks.orgLiveVoiceEnabled,
}));

vi.mock('../contexts/PhilStateContext', () => ({
  usePhilInput: () => 'current draft',
  usePhilIsTyping: () => false,
  usePhilIsQueueProcessing: () => false,
  usePhilQueueLength: () => 0,
  usePhilMessagesSetter: () => stripMocks.setMessages,
  useOptionalPhilHydrationRef: () => null,
}));

vi.mock('../constants/philVoice', () => ({
  PHIL_VOICE_PERSONA_STORAGE_KEY: 'ml_phil_voice_persona_v1',
  isPhilXaiVoiceFeatureEnabled: () => stripMocks.voiceEnabled,
}));

vi.mock('../voice/voiceGestureAudioUnlock', () => ({
  primeVoiceAudioFromGesture: () => stripMocks.primeGesture(),
}));

vi.mock('../hooks/usePhilVoiceEntitlement', () => ({
  usePhilVoiceEntitlement: () => ({ voiceEntitled: stripMocks.voiceEntitled }),
}));

vi.mock('../hooks/usePhilVoiceConsent', () => ({
  usePhilVoiceConsent: () => ({
    voiceConsentGranted: stripMocks.voiceConsentGranted,
    consentModalOpen: stripMocks.consentModalOpen,
    openConsentModal: stripMocks.openConsentModal,
    dismissConsentModal: stripMocks.dismissConsentModal,
    grantVoiceConsent: stripMocks.grantVoiceConsent,
  }),
}));

vi.mock('../hooks/usePhilVoiceInput', () => ({
  usePhilVoiceInput: (cb: (text: string) => void, opts?: { disabled?: boolean }) => {
    stripMocks.capturedTranscriptCb = cb;
    stripMocks.voiceInputDisabled = Boolean(opts?.disabled);
    return { isListening: false, toggleListening: stripMocks.toggleListening };
  },
}));

vi.mock('../hooks/usePhilSovereignVoiceSession', () => ({
  usePhilSovereignVoiceSession: () => ({
    liveError: null,
    boundConversationId: '11111111-1111-4111-8111-111111111111',
    callStage: stripMocks.callStage,
    isMuted: stripMocks.isMuted,
    toggleMute: stripMocks.toggleMute,
    userTranscript: stripMocks.userTranscript,
    assistantTranscript: stripMocks.assistantTranscript,
    toggleLive: stripMocks.toggleLive,
    stopLive: stripMocks.stopLive,
    isLive: stripMocks.isLive,
    isConnecting: stripMocks.isConnecting,
  }),
}));

vi.mock('./PhilVoiceConsentModal', () => ({
  PhilVoiceConsentModal: ({
    open,
    onConfirm,
  }: {
    open: boolean;
    onConfirm: () => void;
    onDismiss: () => void;
  }) =>
    open ? (
      <button type="button" onClick={onConfirm}>
        confirm-voice-consent
      </button>
    ) : null,
}));

vi.mock('./PhilInputArea', () => ({
  PhilInputArea: ({
    voiceComposer,
  }: {
    voiceComposer?: {
      notice: string | null;
      onDismissNotice: () => void;
      liveVoice: {
        show: boolean;
        persona?: string;
        onTogglePersona?: () => void;
        onLiveClick: () => void;
      };
    };
  }) => (
    <div>
      <span data-testid="voice-composer-present">{String(Boolean(voiceComposer))}</span>
      {voiceComposer ? (
        <>
          <span data-testid="live-show">{String(voiceComposer.liveVoice.show)}</span>
          <span data-testid="live-persona">{voiceComposer.liveVoice.persona ?? 'none'}</span>
          <span data-testid="voice-notice">{voiceComposer.notice ?? 'none'}</span>
          <button type="button" onClick={voiceComposer.liveVoice.onLiveClick}>
            start-live-voice
          </button>
          <button type="button" onClick={() => voiceComposer.liveVoice.onTogglePersona?.()}>
            toggle-persona
          </button>
          <button type="button" onClick={voiceComposer.onDismissNotice}>
            dismiss-notice
          </button>
        </>
      ) : null}
    </div>
  ),
}));

import { PhilWorkspaceInputStrip } from './PhilWorkspaceInputStrip';

function renderStrip(wrappedSetInput = vi.fn()) {
  return render(
    <PhilWorkspaceInputStrip
      wrappedSetInput={wrappedSetInput}
      attachment={null}
      setAttachment={vi.fn()}
      fileInputRef={createRef<HTMLInputElement>()}
      textareaRef={createRef<HTMLTextAreaElement>()}
      handleFileChange={vi.fn()}
      handlePrimarySend={vi.fn()}
      isReadOnlySharedThread={false}
      activeSelections={[]}
      nonprofitId="np-1"
      activeConversationId="11111111-1111-4111-8111-111111111111"
      activePhilModeKey="default"
      lastUserMessageText={null}
    />,
  );
}

describe('PhilWorkspaceInputStrip', () => {
  beforeEach(() => {
    window.localStorage.clear();
    stripMocks.voiceEnabled = true;
    stripMocks.orgLiveVoiceEnabled = false;
    stripMocks.voiceEntitled = true;
    stripMocks.voiceConsentGranted = false;
    stripMocks.consentModalOpen = false;
    stripMocks.isLive = false;
    stripMocks.isConnecting = false;
    stripMocks.callStage = 'listening';
    stripMocks.isMuted = false;
    stripMocks.userTranscript = '';
    stripMocks.assistantTranscript = '';
    stripMocks.openConsentModal.mockReset();
    stripMocks.grantVoiceConsent.mockReset();
    stripMocks.toggleLive.mockReset();
    stripMocks.stopLive.mockReset();
    stripMocks.toggleMute.mockReset();
    stripMocks.setMessages.mockReset();
    stripMocks.primeGesture.mockReset();
  });

  it('omits all composer voice controls when phil.live_voice is off and enables them when phil.live_voice is on', async () => {
    stripMocks.voiceEnabled = false;
    stripMocks.orgLiveVoiceEnabled = false;
    const { unmount } = renderStrip();
    expect(screen.getByTestId('voice-composer-present').textContent).toBe('false');
    expect(screen.queryByTestId('live-show')).toBeNull();
    expect(stripMocks.voiceInputDisabled).toBe(true);
    unmount();

    stripMocks.orgLiveVoiceEnabled = true;
    renderStrip();
    expect(screen.getByTestId('voice-composer-present').textContent).toBe('true');
    expect(screen.getByTestId('live-show').textContent).toBe('true');
    expect(stripMocks.voiceInputDisabled).toBe(false);

    fireEvent.click(screen.getByText('start-live-voice'));
    expect(stripMocks.primeGesture).toHaveBeenCalled();
    await waitFor(() => {
      expect(stripMocks.openConsentModal).toHaveBeenCalledTimes(1);
    });
  });

  it('opens consent modal before starting sovereign live voice and starts after confirmation', async () => {
    stripMocks.consentModalOpen = true;
    renderStrip();
    expect(screen.getByTestId('live-show').textContent).toBe('true');

    fireEvent.click(screen.getByText('start-live-voice'));
    await waitFor(() => {
      expect(stripMocks.openConsentModal).toHaveBeenCalledTimes(1);
    });
    expect(stripMocks.toggleLive).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByText('confirm-voice-consent'));
    expect(stripMocks.grantVoiceConsent).toHaveBeenCalledTimes(1);
    expect(stripMocks.toggleLive).toHaveBeenCalledTimes(1);
  });

  it('surfaces tier notice when unentitled and appends dictated voice text cleanly', async () => {
    stripMocks.voiceEntitled = false;
    let draft = 'Hello';
    const setDraft = vi.fn((updater: string | ((prev: string) => string)) => {
      draft = typeof updater === 'function' ? updater(draft) : updater;
    });
    renderStrip(setDraft);

    fireEvent.click(screen.getByText('start-live-voice'));
    await waitFor(() => {
      expect(screen.getByTestId('voice-notice').textContent).toBe('tier');
    });
    fireEvent.click(screen.getByText('dismiss-notice'));
    await waitFor(() => {
      expect(screen.getByTestId('voice-notice').textContent).toBe('none');
    });

    stripMocks.capturedTranscriptCb?.('world');
    expect(draft).toBe('Hello world');
  });

  it('renders the live call strip above the composer while live and locks voice to Phil', async () => {
    stripMocks.isLive = true;
    stripMocks.callStage = 'speaking';
    stripMocks.userTranscript = 'What is our runway?';
    stripMocks.assistantTranscript = 'Runway is 8 months.';
    renderStrip();

    expect(await screen.findByTestId('phil-live-voice-call-strip')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Phil is speaking');
    expect(screen.getByTestId('live-persona')).toHaveTextContent('phil');
    expect(screen.queryByRole('button', { name: 'Philipa' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mute microphone' }));
    expect(stripMocks.toggleMute).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'End live voice' }));
    expect(stripMocks.stopLive).toHaveBeenCalledTimes(1);
  });

  it('adopts shared PhilLiveVoiceProvider state seamlessly without mounting a duplicate standalone session', async () => {
    const sharedController: PhilLiveVoiceControllerValue = {
      sovereignVoiceEnabled: true,
      voiceEntitled: true,
      isLive: true,
      isConnecting: false,
      callStage: 'listening',
      isMuted: false,
      liveError: null,
      userTranscript: 'Shared pill-bar question',
      assistantTranscript: 'Shared reply in sheet',
      voicePersona: 'phil',
      setVoicePersona: vi.fn(),
      togglePersona: vi.fn(),
      onLiveVoiceClick: vi.fn(),
      toggleMute: vi.fn(),
      stopLive: vi.fn(),
      notice: null,
      dismissNotice: vi.fn(),
    };

    render(
      <PhilLiveVoiceProvider value={sharedController}>
        <PhilWorkspaceInputStrip
          wrappedSetInput={vi.fn()}
          attachment={null}
          setAttachment={vi.fn()}
          fileInputRef={createRef<HTMLInputElement>()}
          textareaRef={createRef<HTMLTextAreaElement>()}
          handleFileChange={vi.fn()}
          handlePrimarySend={vi.fn()}
          isReadOnlySharedThread={false}
          activeSelections={[]}
          nonprofitId="np-1"
          activeConversationId="11111111-1111-4111-8111-111111111111"
          activePhilModeKey="default"
          lastUserMessageText={null}
        />
      </PhilLiveVoiceProvider>,
    );

    expect(await screen.findByTestId('phil-live-voice-call-strip')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Phil is listening');
    expect(screen.getByTestId('live-persona')).toHaveTextContent('phil');
    expect(stripMocks.toggleLive).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('start-live-voice'));
    expect(sharedController.onLiveVoiceClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Mute microphone' }));
    expect(sharedController.toggleMute).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'End live voice' }));
    expect(sharedController.stopLive).toHaveBeenCalledTimes(1);
  });
});
