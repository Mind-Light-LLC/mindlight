// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openVoiceTransportSession, SPEECH_HANGOVER_FRAMES } from './voiceTransportSession';
import { pcm16LeBufferToInt16 } from './xaiPcm';

class FakeWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];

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
    queueMicrotask(() => {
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
  sampleRate = 24_000;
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

describe('openVoiceTransportSession', () => {
  const stopTrack = vi.fn();
  let audioTrack: { enabled: boolean; stop: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    FakeWebSocket.instances = [];
    FakeAudioContext.lastProcessor = null;
    stopTrack.mockReset();
    audioTrack = { enabled: true, stop: stopTrack };
    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubGlobal('AudioContext', FakeAudioContext);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [audioTrack],
          getAudioTracks: () => [audioTrack],
        })),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens phil-voice.v1 WebSocket, routes binary/text frames, sends barge_in, and stops cleanly', async () => {
    const onAudioBuffer = vi.fn();
    const onTextFrame = vi.fn();
    const onSocketError = vi.fn();
    const onServerClose = vi.fn();

    const transport = await openVoiceTransportSession({
      url: 'wss://voice.mindlight.studio/ws/voice',
      pass: 'v1.pass.sig',
      accessToken: 'jwt-token',
      onAudioBuffer,
      onTextFrame,
      onSocketError,
      onServerClose,
    });

    const ws = FakeWebSocket.instances[0];
    expect(ws.protocols).toEqual(['phil-voice.v1', 'phil-voice-pass.v1.pass.sig']);
    expect(ws.binaryType).toBe('arraybuffer');
    expect(JSON.parse(String(ws.sent[0]))).toEqual({
      type: 'start',
      accessToken: 'jwt-token',
      languageCode: 'en-US',
    });

    const buf = new Uint8Array([1, 2, 3, 4]).buffer;
    ws.onmessage?.({ data: buf });
    ws.onmessage?.({ data: '{"type":"state","state":"listening"}' });
    expect(onAudioBuffer).toHaveBeenCalledWith(buf);
    expect(onTextFrame).toHaveBeenCalledWith('{"type":"state","state":"listening"}');

    transport.sendBargeIn();
    expect(JSON.parse(String(ws.sent[1]))).toEqual({ type: 'barge_in' });

    transport.stop();
    expect(JSON.parse(String(ws.sent[2]))).toEqual({ type: 'stop' });
    expect(ws.closeArgs).toEqual({ code: 1000, reason: 'user_stop' });
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('supports initialMuted, setMuted mic gating, and mid-call setVoicePersona', async () => {
    const transport = await openVoiceTransportSession({
      url: 'wss://voice.mindlight.studio/ws/voice',
      pass: 'v1.pass.sig',
      accessToken: 'jwt-token',
      voicePersona: 'philipa',
      initialMuted: true,
      onAudioBuffer: vi.fn(),
      onTextFrame: vi.fn(),
      onSocketError: vi.fn(),
      onServerClose: vi.fn(),
    });

    const ws = FakeWebSocket.instances[0];
    expect(JSON.parse(String(ws.sent[0]))).toEqual({
      type: 'start',
      accessToken: 'jwt-token',
      languageCode: 'en-US',
      voicePersona: 'philipa',
    });
    expect(audioTrack.enabled).toBe(false);

    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.4, -0.4]) },
    });
    expect(ws.sent).toHaveLength(1);

    transport.setMuted(false);
    expect(audioTrack.enabled).toBe(true);
    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.4, -0.4]) },
    });
    expect(ws.sent).toHaveLength(2);
    expect(ws.sent[1]).toBeInstanceOf(ArrayBuffer);

    transport.setMuted(true);
    expect(audioTrack.enabled).toBe(false);
    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.4, -0.4]) },
    });
    expect(ws.sent).toHaveLength(2);

    transport.setVoicePersona('phil');
    expect(JSON.parse(String(ws.sent[2]))).toEqual({
      type: 'voice',
      voicePersona: 'phil',
    });

    transport.stop();
  });

  it('disables autoGainControl, gates quiet room hiss to zero-filled PCM after speech hangover, and sends page context updates', async () => {
    const getUserMediaSpy = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    const transport = await openVoiceTransportSession({
      url: 'wss://voice.mindlight.studio/ws/voice',
      pass: 'v1.pass.sig',
      accessToken: 'jwt-token',
      pageContext: 'grants',
      pageEntityId: 'grant-99',
      onAudioBuffer: vi.fn(),
      onTextFrame: vi.fn(),
      onSocketError: vi.fn(),
      onServerClose: vi.fn(),
    });

    expect(getUserMediaSpy).toHaveBeenCalledWith({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });

    const ws = FakeWebSocket.instances[0];
    expect(JSON.parse(String(ws.sent[0]))).toEqual({
      type: 'start',
      accessToken: 'jwt-token',
      languageCode: 'en-US',
      pageContext: 'grants',
      pageEntityId: 'grant-99',
    });

    const quietRoomHiss = new Float32Array([0.002, -0.002, 0.001, -0.001]);
    const activeSpeech = new Float32Array([0.25, -0.25, 0.25, -0.25]);

    // Quiet silence before speech sends zero-filled keepalive PCM16 bytes.
    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => quietRoomHiss },
    });
    const silentFrame = pcm16LeBufferToInt16(ws.sent[1] as ArrayBuffer);
    expect(Array.from(silentFrame)).toEqual([0, 0, 0, 0]);

    // Speech opens the gate and arms SPEECH_HANGOVER_FRAMES.
    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => activeSpeech },
    });
    const speechFrame = pcm16LeBufferToInt16(ws.sent[2] as ArrayBuffer);
    expect(speechFrame[0]).toBeGreaterThan(8000);

    // Next SPEECH_HANGOVER_FRAMES quiet frames pass through to preserve trailing consonants.
    for (let i = 0; i < SPEECH_HANGOVER_FRAMES; i += 1) {
      FakeAudioContext.lastProcessor?.onaudioprocess?.({
        inputBuffer: { getChannelData: () => quietRoomHiss },
      });
      const hangoverSamples = pcm16LeBufferToInt16(ws.sent[3 + i] as ArrayBuffer);
      expect(hangoverSamples.some((s) => s !== 0)).toBe(true);
    }

    // Once hangover reaches 0, quiet room hiss is zero-filled again.
    FakeAudioContext.lastProcessor?.onaudioprocess?.({
      inputBuffer: { getChannelData: () => quietRoomHiss },
    });
    const postHangoverSilent = pcm16LeBufferToInt16(
      ws.sent[3 + SPEECH_HANGOVER_FRAMES] as ArrayBuffer,
    );
    expect(Array.from(postHangoverSilent)).toEqual([0, 0, 0, 0]);

    transport.sendContext('finances', null);
    expect(JSON.parse(String(ws.sent[4 + SPEECH_HANGOVER_FRAMES]))).toEqual({
      type: 'context',
      pageContext: 'finances',
    });

    transport.sendContext('grants', 'grant-42');
    expect(JSON.parse(String(ws.sent[5 + SPEECH_HANGOVER_FRAMES]))).toEqual({
      type: 'context',
      pageContext: 'grants',
      pageEntityId: 'grant-42',
    });

    transport.stop();
  });
});
