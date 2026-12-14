// @vitest-environment jsdom
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isPhilVoiceBeaconEnabled } from '../../constants/philVoice';
import { PhilStateProvider } from '../../contexts/PhilStateContext';
import { usePhilLiveVoiceContext } from '../../contexts/PhilLiveVoiceContext';

const dockVoiceMocks = vi.hoisted(() => ({
  liveVoiceFlag: false,
  activeConversationId: null as string | null,
  setActiveConversationId: vi.fn((next: string | null) => {
    dockVoiceMocks.activeConversationId = next;
  }),
  storePhilHandoff: vi.fn(),
  primeGesture: vi.fn(),
  dictationToggle: vi.fn(),
  openConsentModal: vi.fn(),
  dismissConsentModal: vi.fn(),
  grantVoiceConsent: vi.fn(),
  isLive: false,
  isConnecting: false,
  toggleLive: vi.fn(() => {
    dockVoiceMocks.isLive = !dockVoiceMocks.isLive;
  }),
  stopLive: vi.fn(() => {
    dockVoiceMocks.isLive = false;
  }),
  toggleMute: vi.fn(),
  lastPageContext: null as string | null | undefined,
  lastPageEntityId: null as string | null | undefined,
  onAssistantTurnResult: undefined as
    | ((turn: { turnId: string; payload: Record<string, unknown> }) => void | Promise<void>)
    | undefined,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.live_voice' && dockVoiceMocks.liveVoiceFlag,
}));

vi.mock('../../PhilView', () => ({
  default: function PhilViewStub() {
    const shared = usePhilLiveVoiceContext();
    return <div data-testid="phil-view-stub" data-shared-live={String(Boolean(shared?.isLive))} />;
  },
}));

vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    conversations: [],
    activeConversationId: dockVoiceMocks.activeConversationId,
    setActiveConversationId: dockVoiceMocks.setActiveConversationId,
  }),
}));

vi.mock('../../hooks/philHandoff', () => ({
  storePhilHandoff: (handoff: unknown) => dockVoiceMocks.storePhilHandoff(handoff),
}));

vi.mock('../../voice/voiceGestureAudioUnlock', () => ({
  primeVoiceAudioFromGesture: () => dockVoiceMocks.primeGesture(),
}));

vi.mock('../../hooks/usePhilVoiceEntitlement', () => ({
  usePhilVoiceEntitlement: () => ({ voiceEntitled: true }),
}));

vi.mock('../../hooks/usePhilVoiceConsent', () => ({
  usePhilVoiceConsent: () => ({
    voiceConsentGranted: true,
    consentModalOpen: false,
    openConsentModal: dockVoiceMocks.openConsentModal,
    dismissConsentModal: dockVoiceMocks.dismissConsentModal,
    grantVoiceConsent: dockVoiceMocks.grantVoiceConsent,
  }),
}));

vi.mock('../../hooks/usePhilSovereignVoiceSession', () => ({
  usePhilSovereignVoiceSession: (args: {
    pageContext?: string | null;
    pageEntityId?: string | null;
    onAssistantTurnResult?: (turn: {
      turnId: string;
      payload: Record<string, unknown>;
    }) => void | Promise<void>;
  }) => {
    dockVoiceMocks.lastPageContext = args.pageContext;
    dockVoiceMocks.lastPageEntityId = args.pageEntityId;
    dockVoiceMocks.onAssistantTurnResult = args.onAssistantTurnResult;
    return {
      liveError: null,
      boundConversationId: dockVoiceMocks.activeConversationId,
      callStage: 'listening' as const,
      isMuted: false,
      toggleMute: dockVoiceMocks.toggleMute,
      userTranscript: 'What grants close soon?',
      assistantTranscript: 'Two grants close soon.',
      toggleLive: dockVoiceMocks.toggleLive,
      stopLive: dockVoiceMocks.stopLive,
      isLive: dockVoiceMocks.isLive,
      isConnecting: dockVoiceMocks.isConnecting,
    };
  },
}));

vi.mock('./philOrbState', () => ({
  usePhilOrbState: () => 'idle',
  orbStatusLine: () => 'Ready when you are',
}));

vi.mock('./usePhilIslandVoiceArming', () => ({
  usePhilIslandVoiceArming: () => ({
    isArmed: false,
    interimTranscript: '',
    available: true,
    toggle: dockVoiceMocks.dictationToggle,
  }),
}));

import { PhilIslandDock } from './PhilIslandDock';

describe('PhilIslandDock inline pill-bar live voice and sheet continuity', () => {
  beforeEach(() => {
    dockVoiceMocks.liveVoiceFlag = false;
    dockVoiceMocks.activeConversationId = null;
    dockVoiceMocks.isLive = false;
    dockVoiceMocks.isConnecting = false;
    dockVoiceMocks.setActiveConversationId.mockClear();
    dockVoiceMocks.storePhilHandoff.mockClear();
    dockVoiceMocks.primeGesture.mockClear();
    dockVoiceMocks.dictationToggle.mockClear();
    dockVoiceMocks.toggleLive.mockClear();
    dockVoiceMocks.stopLive.mockClear();
    dockVoiceMocks.toggleMute.mockClear();
  });

  it('starts two-way live voice inline on the pill bar without opening the sheet and hands the active call into the sheet on demand', async () => {
    dockVoiceMocks.liveVoiceFlag = true;
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <PhilStateProvider>
          <PhilIslandDock
            nonprofit={{ id: 'org-1', name: 'Org' }}
            user={{ id: 'user-1' }}
            tabId="grants:77777777-7777-4777-8777-777777777777"
            open={open}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
          />
        </PhilStateProvider>
      );
    }

    const { unmount } = render(<Harness />);

    const voiceButton = screen.getByRole('button', { name: 'Talk to Phil' });
    expect(voiceButton).toHaveAttribute('data-beacon', 'idle');
    expect(isPhilVoiceBeaconEnabled()).toBe(true);

    await user.click(voiceButton);

    expect(dockVoiceMocks.dictationToggle).not.toHaveBeenCalled();
    expect(dockVoiceMocks.primeGesture).toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(dockVoiceMocks.toggleLive).toHaveBeenCalledTimes(1);
    });
    expect(dockVoiceMocks.lastPageContext).toBe('grants');
    expect(dockVoiceMocks.lastPageEntityId).toBe('77777777-7777-4777-8777-777777777777');

    const mintedId = dockVoiceMocks.setActiveConversationId.mock.calls[0]?.[0] as string;
    expect(mintedId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

    unmount();
    dockVoiceMocks.isLive = true;
    const { unmount: unmountLive } = render(<Harness />);

    expect(await screen.findByTestId('phil-pill-bar-live-voice')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-island-sheet')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open your conversation with Phil' }));
    expect(dockVoiceMocks.storePhilHandoff).toHaveBeenCalledWith({
      conversationId: mintedId,
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('phil-view-stub')).toHaveAttribute('data-shared-live', 'true');
    expect(dockVoiceMocks.stopLive).not.toHaveBeenCalled();

    unmountLive();
    expect(isPhilVoiceBeaconEnabled()).toBe(false);
  });

  it('auto-opens the Phil sheet with handoff on staged voice draftAction and auto-closes the sheet on pure voice navigation', async () => {
    dockVoiceMocks.liveVoiceFlag = true;
    dockVoiceMocks.isLive = true;
    dockVoiceMocks.activeConversationId = '33333333-3333-4333-8333-333333333333';
    const onOpenChange = vi.fn();
    const navEvents: unknown[] = [];
    const onNav = (e: Event) => navEvents.push((e as CustomEvent<unknown>).detail);
    window.addEventListener('phil-ui-action', onNav);

    function ChoreoHarness() {
      const [open, setOpen] = React.useState(false);
      return (
        <PhilStateProvider>
          <PhilIslandDock
            nonprofit={{ id: 'org-1', name: 'Org' }}
            user={{ id: 'user-1' }}
            tabId="home"
            open={open}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
          />
        </PhilStateProvider>
      );
    }

    try {
      const { unmount } = render(<ChoreoHarness />);
      expect(await screen.findByTestId('phil-pill-bar-live-voice')).toBeInTheDocument();
      expect(screen.queryByTestId('phil-island-sheet')).not.toBeInTheDocument();

      // 1. Voice turn stages a governed action while sheet is closed -> opens sheet with active conversation handoff!
      await act(async () => {
        await dockVoiceMocks.onAssistantTurnResult?.({
          turnId: 'voice-stage-1',
          payload: {
            message: { text: 'I staged that grant submission. Confirm on screen when ready.' },
            artifacts: {
              draftAction: { kind: 'grant_submit', applicationId: 'app-99' },
            },
          },
        });
      });

      expect(dockVoiceMocks.storePhilHandoff).toHaveBeenCalledWith({
        conversationId: '33333333-3333-4333-8333-333333333333',
      });
      expect(onOpenChange).toHaveBeenCalledWith(true);
      expect(screen.getByTestId('phil-island-sheet')).toBeInTheDocument();
      expect(screen.getByTestId('phil-view-stub')).toHaveAttribute('data-shared-live', 'true');

      onOpenChange.mockClear();

      // 2. Voice turn navigates to financials with no staged review card while sheet is open ->
      // dispatches navigation AND closes the modal sheet back to the inline live-voice pill strip!
      await act(async () => {
        await dockVoiceMocks.onAssistantTurnResult?.({
          turnId: 'voice-nav-1',
          payload: {
            message: { text: 'Taking you to Financials.' },
            artifacts: {
              taskActions: [
                {
                  taskActionVersion: 1,
                  stepIndex: 0,
                  intent: 'Open Financials',
                  actionKind: 'navigate',
                  target: 'financials',
                  args: {},
                  risk: 'read_only',
                },
              ],
            },
          },
        });
      });

      expect(navEvents).toHaveLength(1);
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(screen.queryByTestId('phil-island-sheet')).not.toBeInTheDocument();
      expect(screen.getByTestId('phil-pill-bar-live-voice')).toBeInTheDocument();
      expect(dockVoiceMocks.stopLive).not.toHaveBeenCalled();

      unmount();
    } finally {
      window.removeEventListener('phil-ui-action', onNav);
    }
  });
});
