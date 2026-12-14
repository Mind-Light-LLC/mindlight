import { describe, expect, it } from 'vitest';
import {
  buildVoiceSubprotocols,
  isVoicePersona,
  parseVoiceServerFrame,
  resolveSovereignRealtimeUrl,
  VOICE_PERSONAS,
  voicePersonaLabel,
} from './voiceProtocol';

describe('voiceProtocol', () => {
  it('validates voice personas and labels', () => {
    expect(VOICE_PERSONAS).toEqual(['phil', 'philipa']);
    expect(isVoicePersona('phil')).toBe(true);
    expect(isVoicePersona('philipa')).toBe(true);
    expect(isVoicePersona('other')).toBe(false);
    expect(isVoicePersona(null)).toBe(false);
    expect(voicePersonaLabel('phil')).toBe('Phil');
    expect(voicePersonaLabel('philipa')).toBe('Philipa');
  });

  it('builds phil-voice.v1 and phil-voice-pass.<pass> subprotocols', () => {
    expect(buildVoiceSubprotocols('v1.abc.sig')).toEqual([
      'phil-voice.v1',
      'phil-voice-pass.v1.abc.sig',
    ]);
  });

  it('validates approved wss sovereign relay endpoints', () => {
    expect(resolveSovereignRealtimeUrl('wss://voice.mindlight.studio/ws/voice')).toBe(
      'wss://voice.mindlight.studio/ws/voice',
    );
    expect(() => resolveSovereignRealtimeUrl('ws://voice.mindlight.studio/ws/voice')).toThrow(
      'Insecure voice endpoint rejected',
    );
    expect(() => resolveSovereignRealtimeUrl('wss://evil.example.com/ws/voice')).toThrow(
      'Unapproved voice endpoint rejected',
    );
  });

  it('parses all phil-voice.v1 server control frames and rejects malformed JSON', () => {
    expect(
      parseVoiceServerFrame(
        JSON.stringify({
          type: 'ready',
          protocol: 'phil-voice.v1',
          sampleRate: 24000,
          conversationId: 'conv-uuid',
        }),
      ),
    ).toEqual({
      type: 'ready',
      protocol: 'phil-voice.v1',
      sampleRate: 24000,
      conversationId: 'conv-uuid',
    });

    expect(parseVoiceServerFrame(JSON.stringify({ type: 'state', state: 'thinking' }))).toEqual({
      type: 'state',
      state: 'thinking',
    });

    expect(parseVoiceServerFrame(JSON.stringify({ type: 'state', state: 'speaking' }))).toEqual({
      type: 'state',
      state: 'speaking',
    });

    expect(
      parseVoiceServerFrame(
        JSON.stringify({ type: 'transcript', final: false, text: 'Hello', utteranceId: 'u-1' }),
      ),
    ).toEqual({
      type: 'transcript',
      final: false,
      text: 'Hello',
      utteranceId: 'u-1',
    });

    expect(
      parseVoiceServerFrame(
        JSON.stringify({ type: 'reply_text', turnId: 't-1', delta: 'Hi there' }),
      ),
    ).toEqual({
      type: 'reply_text',
      turnId: 't-1',
      delta: 'Hi there',
    });

    expect(
      parseVoiceServerFrame(
        JSON.stringify({
          type: 'phil_frame',
          turnId: 't-1',
          frame: { type: 'result', answer: 'Grounded reply' },
        }),
      ),
    ).toEqual({
      type: 'phil_frame',
      turnId: 't-1',
      frame: { type: 'result', answer: 'Grounded reply' },
    });

    expect(
      parseVoiceServerFrame(
        JSON.stringify({ type: 'response.cancel', turnId: 't-1', reason: 'barge_in' }),
      ),
    ).toEqual({
      type: 'response.cancel',
      turnId: 't-1',
      reason: 'barge_in',
    });

    expect(
      parseVoiceServerFrame(
        JSON.stringify({ type: 'error', code: 'token_mismatch', message: 'Token mismatch' }),
      ),
    ).toEqual({
      type: 'error',
      code: 'token_mismatch',
      message: 'Token mismatch',
    });

    expect(parseVoiceServerFrame('not-json')).toBeNull();
    expect(parseVoiceServerFrame(JSON.stringify({ type: 'unknown' }))).toBeNull();
  });
});
