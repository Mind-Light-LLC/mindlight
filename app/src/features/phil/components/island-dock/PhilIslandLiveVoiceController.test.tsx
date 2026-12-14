// @vitest-environment jsdom
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PhilStateProvider,
  usePhilHydrationRef,
  usePhilMessages,
  type PhilHydrationTracker,
} from '../../contexts/PhilStateContext';
import type { PhilLiveVoiceControllerValue } from '../../contexts/PhilLiveVoiceContext';
import type { PhilMessage } from '../../types';

const ctrlMocks = vi.hoisted(() => ({
  voiceEntitled: true,
  voiceConsentGranted: true,
  consentModalOpen: false,
  openConsentModal: vi.fn(),
  dismissConsentModal: vi.fn(),
  grantVoiceConsent: vi.fn(),
  primeGesture: vi.fn(),
  toggleLive: vi.fn(),
  stopLive: vi.fn(),
  toggleMute: vi.fn(),
  isLive: false,
  isConnecting: false,
  boundConversationId: null as string | null,
  sessionCallbacks: {} as {
    pageContext?: string | null;
    pageEntityId?: string | null;
    onUserUtteranceFinal?: (u: { utteranceId: string; text: string }) => void;
    onAssistantReplyStream?: (t: { turnId: string; text: string }) => void;
    onAssistantTurnResult?: (t: {
      turnId: string;
      payload: Record<string, unknown>;
    }) => void | Promise<void>;
  },
}));

vi.mock('../../hooks/usePhilVoiceEntitlement', () => ({
  usePhilVoiceEntitlement: () => ({ voiceEntitled: ctrlMocks.voiceEntitled }),
}));

vi.mock('../../hooks/usePhilVoiceConsent', () => ({
  usePhilVoiceConsent: () => ({
    voiceConsentGranted: ctrlMocks.voiceConsentGranted,
    consentModalOpen: ctrlMocks.consentModalOpen,
    openConsentModal: ctrlMocks.openConsentModal,
    dismissConsentModal: ctrlMocks.dismissConsentModal,
    grantVoiceConsent: ctrlMocks.grantVoiceConsent,
  }),
}));

vi.mock('../../voice/voiceGestureAudioUnlock', () => ({
  primeVoiceAudioFromGesture: () => ctrlMocks.primeGesture(),
}));

vi.mock('../../hooks/usePhilSovereignVoiceSession', () => ({
  usePhilSovereignVoiceSession: (args: {
    pageContext?: string | null;
    pageEntityId?: string | null;
    onUserUtteranceFinal?: (u: { utteranceId: string; text: string }) => void;
    onAssistantReplyStream?: (t: { turnId: string; text: string }) => void;
    onAssistantTurnResult?: (t: {
      turnId: string;
      payload: Record<string, unknown>;
    }) => void | Promise<void>;
  }) => {
    ctrlMocks.sessionCallbacks = args;
    return {
      liveError: null,
      boundConversationId: ctrlMocks.boundConversationId,
      callStage: 'listening' as const,
      isMuted: false,
      toggleMute: ctrlMocks.toggleMute,
      userTranscript: '',
      assistantTranscript: '',
      toggleLive: ctrlMocks.toggleLive,
      stopLive: ctrlMocks.stopLive,
      isLive: ctrlMocks.isLive,
      isConnecting: ctrlMocks.isConnecting,
    };
  },
}));

vi.mock('../PhilVoiceConsentModal', () => ({
  PhilVoiceConsentModal: ({
    open,
    onConfirm,
    onDismiss,
  }: {
    open: boolean;
    onConfirm: () => void;
    onDismiss: () => void;
  }) =>
    open ? (
      <div>
        <button type="button" onClick={onConfirm}>
          confirm-consent
        </button>
        <button type="button" onClick={onDismiss}>
          dismiss-consent
        </button>
      </div>
    ) : null,
}));

import {
  PhilIslandLiveVoiceController,
  type PhilIslandLiveVoiceControllerProps,
} from './PhilIslandLiveVoiceController';

function StateInspector({
  onSnapshot,
}: {
  onSnapshot: (snap: { messages: PhilMessage[]; hydration: PhilHydrationTracker }) => void;
}) {
  const messages = usePhilMessages();
  const hydrationRef = usePhilHydrationRef();
  onSnapshot({ messages, hydration: hydrationRef.current });
  return null;
}

function makeNavStep(target: string, intent = `Open ${target}`) {
  return {
    taskActionVersion: 1,
    stepIndex: 0,
    intent,
    actionKind: 'navigate' as const,
    target,
    args: {},
    risk: 'read_only' as const,
  };
}

function buildControllerTree(
  props: Partial<PhilIslandLiveVoiceControllerProps>,
  onSnapshot?: (snap: { messages: PhilMessage[]; hydration: PhilHydrationTracker }) => void,
) {
  return (
    <PhilStateProvider>
      <PhilIslandLiveVoiceController
        nonprofitId="np-1"
        activeConversationId="11111111-1111-4111-8111-111111111111"
        consumePendingStart={() => false}
        onControllerChange={() => {}}
        {...props}
      />
      {onSnapshot ? <StateInspector onSnapshot={onSnapshot} /> : null}
    </PhilStateProvider>
  );
}

describe('PhilIslandLiveVoiceController', () => {
  beforeEach(() => {
    window.localStorage.clear();
    ctrlMocks.voiceEntitled = true;
    ctrlMocks.voiceConsentGranted = true;
    ctrlMocks.consentModalOpen = false;
    ctrlMocks.isLive = false;
    ctrlMocks.isConnecting = false;
    ctrlMocks.boundConversationId = null;
    ctrlMocks.openConsentModal.mockClear();
    ctrlMocks.dismissConsentModal.mockClear();
    ctrlMocks.grantVoiceConsent.mockClear();
    ctrlMocks.primeGesture.mockClear();
    ctrlMocks.toggleLive.mockClear();
    ctrlMocks.stopLive.mockClear();
    ctrlMocks.toggleMute.mockClear();
  });

  it('consumes pending start on mount, mints a fresh UUID thread, marks hydrationRef, and syncs live turns', async () => {
    let latestController: PhilLiveVoiceControllerValue | null = null;
    let latestSnapshot = {
      messages: [] as PhilMessage[],
      hydration: { hasHydrated: false, hydratedConversationId: null } as PhilHydrationTracker,
    };
    const consumePendingStart = vi.fn(() => true);
    const onConversationIdChange = vi.fn();

    const { unmount } = render(
      buildControllerTree(
        {
          activeConversationId: null,
          onConversationIdChange,
          consumePendingStart,
          onControllerChange: (next) => {
            latestController = next;
          },
        },
        (snap) => {
          latestSnapshot = snap;
        },
      ),
    );

    expect(consumePendingStart).toHaveBeenCalledTimes(1);
    expect(ctrlMocks.primeGesture).toHaveBeenCalledTimes(1);
    expect(onConversationIdChange).toHaveBeenCalledTimes(1);
    const freshId = onConversationIdChange.mock.calls[0][0] as string;
    expect(freshId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(ctrlMocks.toggleLive).toHaveBeenCalledWith(freshId);
    expect(latestSnapshot.hydration).toEqual({
      hasHydrated: true,
      hydratedConversationId: freshId,
    });

    await act(async () => {
      ctrlMocks.sessionCallbacks.onUserUtteranceFinal?.({
        utteranceId: 'u-1',
        text: 'What grants close soon?',
      });
      ctrlMocks.sessionCallbacks.onAssistantReplyStream?.({
        turnId: 't-1',
        text: 'Two grants close soon.',
      });
      await ctrlMocks.sessionCallbacks.onAssistantTurnResult?.({
        turnId: 't-1',
        payload: { message: { text: 'Verified: Two grants close soon.' } },
      });
    });

    expect(latestSnapshot.messages).toHaveLength(2);
    expect(latestSnapshot.messages[0]).toEqual({
      role: 'user',
      content: 'What grants close soon?',
    });
    expect(latestSnapshot.messages[1]).toMatchObject({
      role: 'assistant',
      content: 'Verified: Two grants close soon.',
      voiceTurnId: 't-1',
    });

    act(() => {
      latestController?.togglePersona();
      latestController?.stopLive();
    });
    expect(latestController?.voicePersona).toBe('phil');
    expect(ctrlMocks.stopLive).toHaveBeenCalledTimes(1);

    unmount();
    expect(latestController).toBeNull();
  });

  it('executes safe taskActions whether sheetOpen is false or true, opens sheet on staged review artifacts, and closes sheet on pure navigation', async () => {
    let latestSnapshot = {
      messages: [] as PhilMessage[],
      hydration: { hasHydrated: false, hydratedConversationId: null } as PhilHydrationTracker,
    };
    const navEvents: unknown[] = [];
    const onNav = (e: Event) => navEvents.push((e as CustomEvent<unknown>).detail);
    window.addEventListener('phil-ui-action', onNav);
    const onSheetOpenChange = vi.fn();
    const onConversationIdChange = vi.fn();

    try {
      const snapUpdater = (snap: { messages: PhilMessage[]; hydration: PhilHydrationTracker }) => {
        latestSnapshot = snap;
      };
      const { rerender } = render(
        buildControllerTree(
          {
            pageContext: 'home',
            pageEntityId: 'card-1',
            sheetOpen: false,
            onSheetOpenChange,
            onConversationIdChange,
          },
          snapUpdater,
        ),
      );

      expect(ctrlMocks.sessionCallbacks.pageContext).toBe('home');
      expect(ctrlMocks.sessionCallbacks.pageEntityId).toBe('card-1');

      // 1. sheetOpen=false + navigate + staged draftAction: navigates AND opens sheet for Confirm review
      await act(async () => {
        await ctrlMocks.sessionCallbacks.onAssistantTurnResult?.({
          turnId: 't-nav',
          payload: {
            message: { text: 'Opening Grants and staging your application.' },
            artifacts: {
              draftAction: { kind: 'grant_submit', applicationId: 'app-42' },
              taskActions: [
                makeNavStep('grants', 'Open Grants'),
                {
                  taskActionVersion: 1,
                  stepIndex: 1,
                  intent: 'Create grant',
                  actionKind: 'assistant_action',
                  target: 'grant-create',
                  args: { title: 'Test' },
                  risk: 'commits_on_approve',
                },
              ],
            },
          },
        });
      });

      expect(navEvents).toHaveLength(1);
      expect(onSheetOpenChange).toHaveBeenCalledWith(true);
      expect(latestSnapshot.messages[0]).toMatchObject({
        role: 'assistant',
        assistantRunId: 't-nav',
        voiceTurnId: 't-nav',
        draftAction: { kind: 'grant_submit', applicationId: 'app-42' },
        lamExecution: {
          mode: 'auto_safe_only',
          steps: [
            expect.objectContaining({ actionKind: 'navigate', target: 'grants', status: 'ok' }),
            expect.objectContaining({
              actionKind: 'assistant_action',
              target: 'grant-create',
              status: 'skipped',
              detail: 'auto_safe_only_mode',
            }),
          ],
        },
      });

      onSheetOpenChange.mockClear();

      // 2. sheetOpen=true + pure navigation (open_record grants:<uuid>): navigates AND closes sheet
      rerender(
        buildControllerTree(
          { pageContext: 'grants', sheetOpen: true, onSheetOpenChange, onConversationIdChange },
          snapUpdater,
        ),
      );

      await act(async () => {
        await ctrlMocks.sessionCallbacks.onAssistantTurnResult?.({
          turnId: 't-open-record',
          payload: {
            message: { text: 'Opening the Hewlett application.' },
            artifacts: {
              taskActions: [makeNavStep('grants:4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88')],
            },
          },
        });
      });

      expect(navEvents).toHaveLength(2);
      expect(onSheetOpenChange).toHaveBeenCalledWith(false);
      expect(latestSnapshot.messages[1]).toMatchObject({
        role: 'assistant',
        assistantRunId: 't-open-record',
        voiceTurnId: 't-open-record',
        lamExecution: {
          mode: 'auto_safe_only',
          steps: [
            expect.objectContaining({
              actionKind: 'navigate',
              target: 'grants:4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88',
              status: 'ok',
            }),
          ],
        },
      });

      onSheetOpenChange.mockClear();

      // 3. sheetOpen=false + pure financials navigation stays inline without opening sheet
      rerender(
        buildControllerTree(
          { pageContext: 'grants', sheetOpen: false, onSheetOpenChange, onConversationIdChange },
          snapUpdater,
        ),
      );

      await act(async () => {
        await ctrlMocks.sessionCallbacks.onAssistantTurnResult?.({
          turnId: 't-fin',
          payload: {
            message: { text: 'Taking you to Financials.' },
            artifacts: { taskActions: [makeNavStep('financials')] },
          },
        });
      });

      expect(navEvents).toHaveLength(3);
      expect(onSheetOpenChange).not.toHaveBeenCalled();

      // 4. sheetOpen=false + cards opens sheet and syncs boundConversationId
      ctrlMocks.boundConversationId = '22222222-2222-4222-8222-222222222222';
      rerender(
        buildControllerTree(
          {
            pageContext: 'financials',
            sheetOpen: false,
            onSheetOpenChange,
            onConversationIdChange,
          },
          snapUpdater,
        ),
      );

      await act(async () => {
        await ctrlMocks.sessionCallbacks.onAssistantTurnResult?.({
          turnId: 't-cards',
          payload: {
            message: { text: 'Review this donor draft on screen.' },
            artifacts: { cards: [{ id: 'donor-card-1', kind: 'form', title: 'Add donor' }] },
          },
        });
      });

      expect(onConversationIdChange).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
      expect(onSheetOpenChange).toHaveBeenCalledWith(true);
    } finally {
      window.removeEventListener('phil-ui-action', onNav);
    }
  });

  it('handles tier gating, consent modal confirmation, and active call stop toggle', async () => {
    ctrlMocks.voiceEntitled = false;
    let latestController: PhilLiveVoiceControllerValue | null = null;
    const onControllerChange = (next: PhilLiveVoiceControllerValue | null) => {
      latestController = next;
    };

    const { rerender } = render(buildControllerTree({ onControllerChange }));

    act(() => {
      latestController?.onLiveVoiceClick();
    });
    expect(latestController?.notice).toBe('tier');
    act(() => {
      latestController?.dismissNotice();
    });
    expect(latestController?.notice).toBeNull();

    ctrlMocks.voiceEntitled = true;
    ctrlMocks.voiceConsentGranted = false;
    ctrlMocks.consentModalOpen = true;
    rerender(buildControllerTree({ onControllerChange }));

    act(() => {
      latestController?.onLiveVoiceClick();
    });
    expect(ctrlMocks.openConsentModal).toHaveBeenCalledTimes(1);

    fireEvent.click(await screen.findByText('confirm-consent'));
    expect(ctrlMocks.grantVoiceConsent).toHaveBeenCalledTimes(1);
    expect(ctrlMocks.toggleLive).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', true);

    ctrlMocks.isLive = true;
    rerender(buildControllerTree({ onControllerChange }));
    act(() => {
      latestController?.onLiveVoiceClick();
    });
    expect(ctrlMocks.toggleLive).toHaveBeenCalledTimes(2);
  });
});
