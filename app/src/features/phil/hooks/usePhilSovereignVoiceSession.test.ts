// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const voiceMocks = vi.hoisted(() => ({
  mintSession: vi.fn(),
  append: vi.fn(),
  consentStored: true,
  enqueuedBuffers: [] as ArrayBuffer[],
  cancelCalls: 0,
  closeCalls: 0,
}));

vi.mock('@api', () => ({
  mintPhilVoiceSession: (...args: unknown[]) => voiceMocks.mintSession(...args),
  intelligenceApi: {
    philVoiceMemoryAppend: (...args: unknown[]) => voiceMocks.append(...args),
  },
}));

vi.mock('../constants/philVoice', () => ({
  readPhilVoiceConsentFromStorage: () => voiceMocks.consentStored,
}));

vi.mock('../voice/xaiPlaybackScheduler', () => ({
  PhilVoicePlaybackScheduler: class MockPlaybackScheduler {
    async ensureContext() {}
    resetSchedule() {}
    enqueuePcm16Buffer(buf: ArrayBuffer) {
      voiceMocks.enqueuedBuffers.push(buf);
    }
    cancelPlayback() {
      voiceMocks.cancelCalls += 1;
    }
    async close() {
      voiceMocks.closeCalls += 1;
    }
  },
}));

import { usePhilSovereignVoiceSession } from './usePhilSovereignVoiceSession';

class FakeWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  static failBeforeOpenWithCode: number | null = null;

  url: string;
  protocols: string | string[] | undefined;
  binaryType: BinaryType = 'blob';
  readyState = FakeWebSocket.CONNECTING;
  sent: Array<string | ArrayBuffer> = [];
  closeArgs: { code?: number; reason?: string } | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((ev?: { code?: number }) => void) | null = null;

  constructor(url: string, protocols?: string | string[]) {
    this.url = url;
    this.protocols = protocols;
    FakeWebSocket.instances.push(this);
    const failCode = FakeWebSocket.failBeforeOpenWithCode;
    queueMicrotask(() => {
      if (failCode !== null) {
        this.readyState = FakeWebSocket.CLOSED;
        this.onclose?.({ code: failCode });
        return;
      }
      this.readyState = FakeWebSocket.OPEN;
      this.onopen?.();
    });
  }

  send(payload: string | ArrayBuffer) {
    this.sent.push(payload);
  }

  close(code?: number, reason?: string) {
    this.readyState = FakeWebSocket.CLOSED;
    this.closeArgs = { code, reason };
  }
}

interface FakeProcessor {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  onaudioprocess:
    ((ev: { inputBuffer: { getChannelData: (ch: number) => Float32Array } }) => void) | null;
}

class FakeAudioContext {
  static lastProcessor: FakeProcessor | null = null;
  sampleRate = 48_000;
  destination = {};
  createMediaStreamSource() {
    return { connect: vi.fn(), disconnect: vi.fn() };
  }
  createScriptProcessor(): FakeProcessor {
    const proc: FakeProcessor = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
    FakeAudioContext.lastProcessor = proc;
    return proc;
  }
  createGain() {
    return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
  }
  async close() {}
}

const VALID_CONV_UUID = '11111111-1111-4111-8111-111111111111';

function makeMintedSession(overrides: Record<string, unknown> = {}) {
  return {
    pass: 'v1.pass-body.pass-sig',
    relayUrl: 'wss://voice.mindlight.studio/ws/voice',
    conversationId: VALID_CONV_UUID,
    accessToken: 'supabase-jwt-token',
    voiceModel: 'phil-aws-voice-relay',
    maxSessionSeconds: 900,
    monthlyMinutes: 120,
    expiresAt: '2026-11-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('usePhilSovereignVoiceSession', () => {
  let getUserMediaMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    FakeWebSocket.failBeforeOpenWithCode = null;
    FakeAudioContext.lastProcessor = null;
    voiceMocks.enqueuedBuffers = [];
    voiceMocks.cancelCalls = 0;
    voiceMocks.closeCalls = 0;
    voiceMocks.consentStored = true;
    voiceMocks.mintSession.mockReset();
    voiceMocks.append.mockReset();

    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubGlobal('AudioContext', FakeAudioContext);
    getUserMediaMock = vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] }));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('enforces feature flag, entitlement, consent, and workspace guards before minting', async () => {
    const onTeaserAttempt = vi.fn();

    const { result: disabled } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: true,
        featureEnabled: false,
        voiceConsentGranted: true,
        conversationId: null,
      }),
    );
    await act(async () => disabled.current.toggleLive());
    expect(voiceMocks.mintSession).not.toHaveBeenCalled();

    const { result: unentitled } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: false,
        featureEnabled: true,
        voiceConsentGranted: true,
        conversationId: null,
        onTeaserAttempt,
      }),
    );
    await act(async () => unentitled.current.toggleLive());
    expect(onTeaserAttempt).toHaveBeenCalledTimes(1);

    voiceMocks.consentStored = false;
    const { result: noConsent } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: true,
        featureEnabled: true,
        voiceConsentGranted: false,
        conversationId: null,
      }),
    );
    await act(async () => noConsent.current.toggleLive());
    expect(voiceMocks.mintSession).not.toHaveBeenCalled();

    voiceMocks.consentStored = true;
    const { result: noOrg } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: undefined,
        voiceEntitled: true,
        featureEnabled: true,
        voiceConsentGranted: true,
        conversationId: null,
      }),
    );
    await act(async () => noOrg.current.toggleLive());
    expect(noOrg.current.liveStatus).toBe('error');
    expect(noOrg.current.liveError).toBe('Select a workspace first.');
  });

  it.each([
    { relayUrl: '', expectedError: 'Sovereign voice endpoint missing' },
    {
      relayUrl: 'ws://voice.mindlight.studio/ws/voice',
      expectedError: 'Insecure voice endpoint rejected',
    },
    {
      relayUrl: 'wss://user:secret@voice.mindlight.studio/ws/voice',
      expectedError: 'Insecure voice endpoint rejected',
    },
    {
      relayUrl: 'wss://external-voice.example.com/ws/voice',
      expectedError: 'Unapproved voice endpoint rejected',
    },
  ])(
    'fails closed before opening WebSocket for $expectedError',
    async ({ relayUrl, expectedError }) => {
      voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession({ relayUrl }));
      const { result } = renderHook(() =>
        usePhilSovereignVoiceSession({
          nonprofitId: 'np-1',
          voiceEntitled: true,
          featureEnabled: true,
          voiceConsentGranted: true,
          conversationId: VALID_CONV_UUID,
        }),
      );
      await act(async () => result.current.toggleLive());
      expect(FakeWebSocket.instances).toHaveLength(0);
      expect(result.current.liveStatus).toBe('error');
      expect(result.current.liveError).toBe(expectedError);
    },
  );

  it('speaks phil-voice.v1 end-to-end: subprotocols, binary PCM16, frames, bargeIn, and stop', async () => {
    const onPhilFrame = vi.fn();
    voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession());

    const { result } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: true,
        featureEnabled: true,
        voiceConsentGranted: true,
        conversationId: null,
        onPhilFrame,
      }),
    );

    await act(async () => result.current.toggleLive());

    const mintArg = voiceMocks.mintSession.mock.calls[0][0] as {
      nonprofitId: string;
      conversationId: string;
    };
    expect(mintArg.nonprofitId).toBe('np-1');
    expect(mintArg.conversationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const ws = FakeWebSocket.instances[0];
    expect(ws.protocols).toEqual(['phil-voice.v1', 'phil-voice-pass.v1.pass-body.pass-sig']);
    expect(ws.binaryType).toBe('arraybuffer');
    expect(JSON.parse(String(ws.sent[0]))).toEqual({
      type: 'start',
      accessToken: 'supabase-jwt-token',
      languageCode: 'en-US',
    });
    expect(getUserMediaMock).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    });

    act(() => {
      FakeAudioContext.lastProcessor?.onaudioprocess?.({
        inputBuffer: { getChannelData: () => new Float32Array([0.5, 0.5, -0.5, -0.5]) },
      });
    });
    expect(ws.sent[1]).toBeInstanceOf(ArrayBuffer);
    expect((ws.sent[1] as ArrayBuffer).byteLength).toBe(4);

    const pollyFrame = new Uint8Array([0x00, 0x40, 0x00, 0xc0]).buffer;
    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'ready',
          protocol: 'phil-voice.v1',
          sampleRate: 24000,
          conversationId: VALID_CONV_UUID,
        }),
      });
      ws.onmessage?.({ data: JSON.stringify({ type: 'state', state: 'listening' }) });
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'transcript',
          final: false,
          text: 'What grants',
          utteranceId: 'utt-1',
        }),
      });
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'transcript',
          final: true,
          text: 'What grants close this month?',
          utteranceId: 'utt-1',
        }),
      });
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'phil_frame',
          turnId: 'turn-1',
          frame: { type: 'plan_v1', intent: 'grants_deadlines' },
        }),
      });
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'reply_text',
          turnId: 'turn-1',
          delta: 'Two grants close this month.',
        }),
      });
      ws.onmessage?.({ data: JSON.stringify({ type: 'state', state: 'speaking' }) });
      ws.onmessage?.({ data: pollyFrame });
      ws.onmessage?.({
        data: JSON.stringify({ type: 'response.cancel', turnId: 'turn-1', reason: 'barge_in' }),
      });
    });

    expect(result.current.boundConversationId).toBe(VALID_CONV_UUID);
    expect(result.current.relayState).toBe('speaking');
    expect(result.current.userTranscript).toBe('What grants close this month?');
    expect(result.current.assistantTranscript).toBe('Two grants close this month.');
    expect(onPhilFrame).toHaveBeenCalledWith({ type: 'plan_v1', intent: 'grants_deadlines' });
    expect(voiceMocks.enqueuedBuffers).toEqual([pollyFrame]);
    expect(voiceMocks.cancelCalls).toBe(1);

    act(() => result.current.bargeIn());
    expect(voiceMocks.cancelCalls).toBe(2);
    expect(JSON.parse(String(ws.sent[2]))).toEqual({ type: 'barge_in' });

    await act(async () => result.current.stopLive());
    expect(JSON.parse(String(ws.sent[3]))).toEqual({ type: 'stop' });
    expect(ws.closeArgs).toEqual({ code: 1000, reason: 'user_stop' });
    expect(result.current.liveStatus).toBe('idle');
    expect(voiceMocks.append).not.toHaveBeenCalled();
  });

  it('surfaces token_mismatch on 4401 close and rejects pre-open HTTP 401 handshake', async () => {
    voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession());
    const { result } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: true,
        featureEnabled: true,
        voiceConsentGranted: true,
        conversationId: VALID_CONV_UUID,
      }),
    );
    await act(async () => result.current.toggleLive());
    const ws = FakeWebSocket.instances[0];
    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'error',
          code: 'token_mismatch',
          message: 'Access token does not match voice pass user.',
        }),
      });
      ws.onclose?.({ code: 4401 });
    });
    expect(result.current.liveStatus).toBe('error');
    expect(result.current.relayState).toBe('error');
    expect(result.current.liveError).toBe('Access token does not match voice pass user.');

    FakeWebSocket.failBeforeOpenWithCode = 1006;
    voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession());
    await act(async () => result.current.toggleLive());
    expect(result.current.liveStatus).toBe('error');
    expect(result.current.callStage).toBe('error');
    expect(result.current.liveError).toBe('Voice handshake rejected');
  });

  it('tracks callStage, mute toggling, Phil persona lock, server thinking state, live pageContext updates, and thread callbacks', async () => {
    const onUserUtteranceFinal = vi.fn();
    const onAssistantReplyStream = vi.fn();
    const onAssistantTurnResult = vi.fn();
    voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession());

    const { result, rerender } = renderHook(
      ({
        persona,
        pageContext,
        pageEntityId,
      }: {
        persona: 'phil' | 'philipa';
        pageContext?: string | null;
        pageEntityId?: string | null;
      }) =>
        usePhilSovereignVoiceSession({
          nonprofitId: 'np-1',
          voiceEntitled: true,
          featureEnabled: true,
          voiceConsentGranted: true,
          conversationId: VALID_CONV_UUID,
          voicePersona: persona,
          pageContext,
          pageEntityId,
          onUserUtteranceFinal,
          onAssistantReplyStream,
          onAssistantTurnResult,
        }),
      { initialProps: { persona: 'philipa', pageContext: 'grants', pageEntityId: 'grant-1' } },
    );

    expect(result.current.callStage).toBe('idle');
    expect(result.current.isMuted).toBe(false);

    await act(async () => result.current.toggleLive());
    const ws = FakeWebSocket.instances[0];
    expect(JSON.parse(String(ws.sent[0]))).toEqual({
      type: 'start',
      accessToken: 'supabase-jwt-token',
      languageCode: 'en-US',
      voicePersona: 'phil',
      pageContext: 'grants',
      pageEntityId: 'grant-1',
    });

    act(() => {
      ws.onmessage?.({ data: JSON.stringify({ type: 'state', state: 'listening' }) });
    });
    expect(result.current.callStage).toBe('listening');

    act(() => {
      ws.onmessage?.({ data: JSON.stringify({ type: 'state', state: 'thinking' }) });
    });
    expect(result.current.relayState).toBe('thinking');
    expect(result.current.callStage).toBe('thinking');

    act(() => {
      ws.onmessage?.({ data: JSON.stringify({ type: 'state', state: 'listening' }) });
    });
    expect(result.current.callStage).toBe('listening');

    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(true);
    expect(result.current.callStage).toBe('muted');

    act(() => {
      FakeAudioContext.lastProcessor?.onaudioprocess?.({
        inputBuffer: { getChannelData: () => new Float32Array([0.5, -0.5]) },
      });
    });
    expect(ws.sent).toHaveLength(1);

    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(false);
    expect(result.current.callStage).toBe('listening');

    rerender({ persona: 'phil', pageContext: 'finances', pageEntityId: null });
    expect(JSON.parse(String(ws.sent[1]))).toEqual({
      type: 'context',
      pageContext: 'finances',
    });

    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'transcript',
          final: true,
          text: 'Show our unrestricted balance',
          utteranceId: 'u-1',
        }),
      });
    });
    expect(result.current.callStage).toBe('thinking');
    expect(result.current.userTranscript).toBe('Show our unrestricted balance');
    expect(onUserUtteranceFinal).toHaveBeenCalledWith({
      utteranceId: 'u-1',
      text: 'Show our unrestricted balance',
    });

    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'reply_text',
          turnId: 'turn-1',
          delta: 'Unrestricted cash is ',
        }),
      });
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'reply_text',
          turnId: 'turn-1',
          delta: '$42,000.',
        }),
      });
    });
    expect(result.current.callStage).toBe('listening');
    expect(result.current.assistantTranscript).toBe('Unrestricted cash is $42,000.');
    expect(onAssistantReplyStream).toHaveBeenLastCalledWith({
      turnId: 'turn-1',
      text: 'Unrestricted cash is $42,000.',
    });

    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'phil_frame',
          turnId: 'turn-1',
          frame: {
            type: 'result',
            payload: { message: { text: 'Verified: Unrestricted cash is $42,000.' } },
          },
        }),
      });
    });
    expect(onAssistantTurnResult).toHaveBeenCalledWith({
      turnId: 'turn-1',
      payload: { message: { text: 'Verified: Unrestricted cash is $42,000.' } },
    });

    // Next user turn resets userTranscript cleanly instead of appending forever
    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'transcript',
          final: true,
          text: 'And restricted grants?',
          utteranceId: 'u-2',
        }),
      });
    });
    expect(result.current.userTranscript).toBe('And restricted grants?');
    expect(result.current.assistantTranscript).toBe('');
    expect(result.current.callStage).toBe('thinking');

    act(() => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'reply_text',
          turnId: 'turn-2',
          delta: 'Restricted grants total $15,000.',
        }),
      });
    });
    expect(result.current.assistantTranscript).toBe('Restricted grants total $15,000.');

    await act(async () => result.current.stopLive());
    expect(result.current.callStage).toBe('idle');
    expect(result.current.isMuted).toBe(false);
  });

  it('honors overrideConversationId and consentGrantedOverride on immediate fresh-thread starts', async () => {
    const freshUuid = '22222222-2222-4222-8222-222222222222';
    voiceMocks.consentStored = false;
    voiceMocks.mintSession.mockResolvedValueOnce(makeMintedSession({ conversationId: freshUuid }));

    const { result } = renderHook(() =>
      usePhilSovereignVoiceSession({
        nonprofitId: 'np-1',
        voiceEntitled: true,
        featureEnabled: true,
        voiceConsentGranted: false,
        conversationId: null,
      }),
    );

    await act(async () => result.current.toggleLive(freshUuid, true));
    expect(voiceMocks.mintSession).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      conversationId: freshUuid,
    });
    expect(result.current.boundConversationId).toBe(freshUuid);
    await act(async () => result.current.stopLive());
  });
});
