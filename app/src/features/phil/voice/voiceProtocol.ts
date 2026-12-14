export const VOICE_PROTOCOL = 'phil-voice.v1';
export const VOICE_PASS_PROTOCOL_PREFIX = 'phil-voice-pass.';
export const VOICE_SAMPLE_RATE_HZ = 24_000;

export const VOICE_CLOSE = {
  normal: 1000,
  goingAway: 1001,
  serviceRestart: 1012,
  tokenMismatch: 4401,
} as const;

export const APPROVED_SOVEREIGN_VOICE_SUFFIXES = [
  '.mindlight.internal',
  '.mindlight.studio',
  '.phil.internal',
  '.amazonaws.com',
  '.on.aws',
] as const;

export type VoiceRelayState =
  'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error';

export const VOICE_PERSONAS = ['phil', 'philipa'] as const;

export type VoicePersona = (typeof VOICE_PERSONAS)[number];

export function isVoicePersona(value: unknown): value is VoicePersona {
  return typeof value === 'string' && (VOICE_PERSONAS as readonly string[]).includes(value);
}

export function voicePersonaLabel(persona: VoicePersona): 'Phil' | 'Philipa' {
  return persona === 'philipa' ? 'Philipa' : 'Phil';
}

export interface VoiceReadyFrame {
  type: 'ready';
  protocol: typeof VOICE_PROTOCOL;
  sampleRate: number;
  conversationId: string;
}

export interface VoiceStateFrame {
  type: 'state';
  state: VoiceRelayState;
}

export interface VoiceTranscriptFrame {
  type: 'transcript';
  final: boolean;
  text: string;
  utteranceId: string;
}

export interface VoiceReplyTextFrame {
  type: 'reply_text';
  turnId: string;
  delta: string;
}

export interface VoicePhilFrame {
  type: 'phil_frame';
  turnId: string;
  frame: Record<string, unknown>;
}

export interface VoiceResponseCancelFrame {
  type: 'response.cancel';
  turnId: string;
  reason: 'barge_in' | 'stop' | 'superseded';
}

export interface VoiceErrorFrame {
  type: 'error';
  code: string;
  message: string;
}

export type VoiceServerFrame =
  | VoiceReadyFrame
  | VoiceStateFrame
  | VoiceTranscriptFrame
  | VoiceReplyTextFrame
  | VoicePhilFrame
  | VoiceResponseCancelFrame
  | VoiceErrorFrame;

const VALID_RELAY_STATES = new Set<VoiceRelayState>([
  'idle',
  'connecting',
  'listening',
  'thinking',
  'speaking',
  'error',
]);

const VALID_CANCEL_REASONS = new Set<VoiceResponseCancelFrame['reason']>([
  'barge_in',
  'stop',
  'superseded',
]);

export function resolveSovereignRealtimeUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Sovereign voice endpoint missing');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid sovereign voice endpoint');
  }
  if (parsed.protocol !== 'wss:' || parsed.username !== '' || parsed.password !== '') {
    throw new Error('Insecure voice endpoint rejected');
  }
  const hostname = parsed.hostname.toLowerCase();
  const isApproved = APPROVED_SOVEREIGN_VOICE_SUFFIXES.some(
    (suffix) => hostname.length > suffix.length && hostname.endsWith(suffix),
  );
  if (!isApproved) throw new Error('Unapproved voice endpoint rejected');
  return parsed.toString();
}

export function buildVoiceSubprotocols(pass: string): [string, string] {
  return [VOICE_PROTOCOL, `${VOICE_PASS_PROTOCOL_PREFIX}${pass}`];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseVoiceServerFrame(raw: string): VoiceServerFrame | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed) || typeof parsed.type !== 'string') return null;

  switch (parsed.type) {
    case 'ready': {
      const conversationId =
        typeof parsed.conversationId === 'string' ? parsed.conversationId.trim() : '';
      if (!conversationId) return null;
      return {
        type: 'ready',
        protocol: VOICE_PROTOCOL,
        sampleRate:
          typeof parsed.sampleRate === 'number' && Number.isFinite(parsed.sampleRate)
            ? parsed.sampleRate
            : VOICE_SAMPLE_RATE_HZ,
        conversationId,
      };
    }
    case 'state': {
      if (
        typeof parsed.state !== 'string' ||
        !VALID_RELAY_STATES.has(parsed.state as VoiceRelayState)
      ) {
        return null;
      }
      return { type: 'state', state: parsed.state as VoiceRelayState };
    }
    case 'transcript': {
      if (typeof parsed.final !== 'boolean' || typeof parsed.text !== 'string') return null;
      const utteranceId =
        typeof parsed.utteranceId === 'string' && parsed.utteranceId
          ? parsed.utteranceId
          : 'default';
      return {
        type: 'transcript',
        final: parsed.final,
        text: parsed.text,
        utteranceId,
      };
    }
    case 'reply_text': {
      if (typeof parsed.delta !== 'string') return null;
      const turnId = typeof parsed.turnId === 'string' ? parsed.turnId : '';
      return { type: 'reply_text', turnId, delta: parsed.delta };
    }
    case 'phil_frame': {
      if (!isPlainRecord(parsed.frame)) return null;
      const turnId = typeof parsed.turnId === 'string' ? parsed.turnId : '';
      return { type: 'phil_frame', turnId, frame: parsed.frame };
    }
    case 'response.cancel': {
      const reasonRaw = typeof parsed.reason === 'string' ? parsed.reason : 'stop';
      const reason = VALID_CANCEL_REASONS.has(reasonRaw as VoiceResponseCancelFrame['reason'])
        ? (reasonRaw as VoiceResponseCancelFrame['reason'])
        : 'stop';
      const turnId = typeof parsed.turnId === 'string' ? parsed.turnId : '';
      return { type: 'response.cancel', turnId, reason };
    }
    case 'error': {
      const code = typeof parsed.code === 'string' && parsed.code ? parsed.code : 'voice_error';
      const message =
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : 'Voice error';
      return { type: 'error', code, message };
    }
    default:
      return null;
  }
}
