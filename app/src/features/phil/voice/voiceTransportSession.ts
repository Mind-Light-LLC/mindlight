import {
  buildVoiceSubprotocols,
  VOICE_CLOSE,
  VOICE_SAMPLE_RATE_HZ,
  type VoicePersona,
} from './voiceProtocol';
import { computePcmRms, expectedPcm16ByteLength, float32ToPcm16Buffer } from './xaiPcm';

const CONNECT_TIMEOUT_MS = 20_000;
export const RMS_SILENCE_THRESHOLD = 0.0045;
export const SPEECH_HANGOVER_FRAMES = 5;

export interface OpenVoiceTransportOptions {
  url: string;
  pass: string;
  accessToken: string;
  languageCode?: string;
  voicePersona?: VoicePersona;
  initialMuted?: boolean;
  pageContext?: string | null;
  pageEntityId?: string | null;
  onAudioBuffer: (buf: ArrayBuffer) => void;
  onTextFrame: (raw: string) => void;
  onSocketError: () => void;
  onServerClose: (code?: number) => void;
}

export interface ActiveVoiceTransport {
  sendBargeIn: () => void;
  setMuted: (muted: boolean) => void;
  setVoicePersona: (persona: VoicePersona) => void;
  sendContext: (pageContext: string | null, pageEntityId?: string | null) => void;
  stop: () => void;
}

function safeDisconnect(node: { disconnect: () => void } | null): void {
  try {
    node?.disconnect();
  } catch {
    /* ignore */
  }
}

export async function openVoiceTransportSession(
  opts: OpenVoiceTransportOptions,
): Promise<ActiveVoiceTransport> {
  let ws: WebSocket | null = new WebSocket(opts.url, buildVoiceSubprotocols(opts.pass));
  ws.binaryType = 'arraybuffer';

  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let mute: GainNode | null = null;
  let isMicMuted = Boolean(opts.initialMuted);
  let closed = false;

  const applyStreamTrackMute = (targetStream: MediaStream | null, muted: boolean) => {
    targetStream?.getAudioTracks?.().forEach((t) => {
      t.enabled = !muted;
    });
  };

  const cleanupMedia = () => {
    safeDisconnect(processor);
    safeDisconnect(source);
    safeDisconnect(mute);
    processor = null;
    source = null;
    mute = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    void audioCtx?.close().catch(() => {});
    audioCtx = null;
  };

  const detachAndCloseSocket = (sendStopFrame: boolean) => {
    const socket = ws;
    ws = null;
    if (!socket) return;
    socket.onclose = null;
    socket.onerror = null;
    socket.onmessage = null;
    if (sendStopFrame && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify({ type: 'stop' }));
      } catch {
        /* ignore */
      }
    }
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      try {
        socket.close(VOICE_CLOSE.normal, 'user_stop');
      } catch {
        /* ignore */
      }
    }
  };

  try {
    ws.onmessage = (ev: { data: unknown }) => {
      if (ev.data instanceof ArrayBuffer) {
        opts.onAudioBuffer(ev.data);
        return;
      }
      if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
        void ev.data
          .arrayBuffer()
          .then((buf) => opts.onAudioBuffer(buf))
          .catch(() => {});
        return;
      }
      if (typeof ev.data === 'string') {
        opts.onTextFrame(ev.data);
      }
    };

    await new Promise<void>((resolve, reject) => {
      let opened = false;
      const timer = window.setTimeout(
        () => reject(new Error('Voice connect timeout')),
        CONNECT_TIMEOUT_MS,
      );
      if (!ws) {
        window.clearTimeout(timer);
        reject(new Error('Voice handshake rejected'));
        return;
      }
      ws.onopen = () => {
        opened = true;
        window.clearTimeout(timer);
        resolve();
      };
      ws.onerror = () => {
        if (!opened) {
          window.clearTimeout(timer);
          reject(new Error('Voice handshake rejected'));
          return;
        }
        opts.onSocketError();
      };
      ws.onclose = (ev?: { code?: number }) => {
        if (!opened) {
          window.clearTimeout(timer);
          reject(
            new Error(
              ev?.code === VOICE_CLOSE.tokenMismatch
                ? 'Voice session authentication failed'
                : 'Voice handshake rejected',
            ),
          );
          return;
        }
        if (closed) return;
        closed = true;
        ws = null;
        cleanupMedia();
        opts.onServerClose(ev?.code);
      };
    });

    const initialPageContext = opts.pageContext?.trim() || '';
    const initialPageEntityId = opts.pageEntityId?.trim() || '';

    ws.send(
      JSON.stringify({
        type: 'start',
        accessToken: opts.accessToken,
        languageCode: opts.languageCode ?? 'en-US',
        ...(opts.voicePersona ? { voicePersona: opts.voicePersona } : {}),
        ...(initialPageContext ? { pageContext: initialPageContext } : {}),
        ...(initialPageEntityId ? { pageEntityId: initialPageEntityId } : {}),
      }),
    );

    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });
    applyStreamTrackMute(stream, isMicMuted);

    audioCtx = new AudioContext();
    source = audioCtx.createMediaStreamSource(stream);
    processor = audioCtx.createScriptProcessor(4096, 1, 1);
    mute = audioCtx.createGain();
    mute.gain.value = 0;
    const sampleRate = audioCtx.sampleRate;
    let hangover = 0;

    processor.onaudioprocess = (e) => {
      if (isMicMuted) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const input = e.inputBuffer.getChannelData(0);
      const rms = computePcmRms(input);
      if (rms >= RMS_SILENCE_THRESHOLD) {
        hangover = SPEECH_HANGOVER_FRAMES;
      }
      let pcmBuffer: ArrayBuffer;
      if (rms >= RMS_SILENCE_THRESHOLD || hangover > 0) {
        if (rms < RMS_SILENCE_THRESHOLD) {
          hangover -= 1;
        }
        pcmBuffer = float32ToPcm16Buffer(input, sampleRate, VOICE_SAMPLE_RATE_HZ);
      } else {
        const expectedBytes = expectedPcm16ByteLength(
          input.length,
          sampleRate,
          VOICE_SAMPLE_RATE_HZ,
        );
        pcmBuffer = new ArrayBuffer(expectedBytes);
      }
      if (pcmBuffer.byteLength === 0) return;
      try {
        ws.send(pcmBuffer);
      } catch {
        /* ignore */
      }
    };

    source.connect(processor);
    processor.connect(mute);
    mute.connect(audioCtx.destination);

    return {
      sendBargeIn: () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'barge_in' }));
          } catch {
            /* ignore */
          }
        }
      },
      setMuted: (muted: boolean) => {
        isMicMuted = muted;
        if (muted) hangover = 0;
        applyStreamTrackMute(stream, muted);
      },
      setVoicePersona: (persona: VoicePersona) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'voice', voicePersona: persona }));
          } catch {
            /* ignore */
          }
        }
      },
      sendContext: (pageContext: string | null, pageEntityId?: string | null) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          const nextContext = pageContext?.trim() || null;
          const nextEntityId = pageEntityId?.trim() || '';
          try {
            ws.send(
              JSON.stringify({
                type: 'context',
                pageContext: nextContext,
                ...(nextEntityId ? { pageEntityId: nextEntityId } : {}),
              }),
            );
          } catch {
            /* ignore */
          }
        }
      },
      stop: () => {
        if (closed) return;
        closed = true;
        detachAndCloseSocket(true);
        cleanupMedia();
      },
    };
  } catch (err) {
    closed = true;
    detachAndCloseSocket(false);
    cleanupMedia();
    throw err;
  }
}
