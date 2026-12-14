import { describe, expect, it, vi } from 'vitest';
import {
  applyVoiceServerTextFrame,
  isPlainVoiceRecord,
  resolveConversationUuid,
  type VoiceFrameSessionContext,
} from './voiceSessionHelpers';

function makeContext(): VoiceFrameSessionContext {
  return {
    finalUtterances: [],
    partialUtterances: new Map(),
    hasAssistantReplied: false,
    assistantTranscript: '',
    activeReplyTurnId: null,
    lastServerError: null,
  };
}

describe('voiceSessionHelpers', () => {
  it('validates plain records and resolves conversation UUIDs', () => {
    const valid = '12345678-1234-1234-1234-123456789abc';
    expect(resolveConversationUuid(`  ${valid}  `)).toBe(valid);
    expect(resolveConversationUuid('not-a-uuid')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(isPlainVoiceRecord({ a: 1 })).toBe(true);
    expect(isPlainVoiceRecord(null)).toBe(false);
    expect(isPlainVoiceRecord(['x'])).toBe(false);
  });

  it('routes ready, state, transcript, reply_text, phil_frame, response.cancel, and error frames', () => {
    const ctx = makeContext();
    const setBoundConversationId = vi.fn();
    const setRelayState = vi.fn();
    const setIsThinking = vi.fn();
    const setUserTranscript = vi.fn();
    const setAssistantTranscript = vi.fn();
    const setLiveError = vi.fn();
    const cancelPlayback = vi.fn();
    const onPhilFrame = vi.fn();
    const onUserUtteranceFinal = vi.fn();
    const onAssistantReplyStream = vi.fn();
    const onAssistantTurnResult = vi.fn();

    const effects = {
      setBoundConversationId,
      setRelayState,
      setIsThinking,
      setUserTranscript,
      setAssistantTranscript,
      setLiveError,
      cancelPlayback,
      onPhilFrame,
      onUserUtteranceFinal,
      onAssistantReplyStream,
      onAssistantTurnResult,
    };

    applyVoiceServerTextFrame('not-json', ctx, effects);
    applyVoiceServerTextFrame(
      JSON.stringify({
        type: 'ready',
        protocol: 'phil-voice.v1',
        sampleRate: 24000,
        conversationId: 'conv-42',
      }),
      ctx,
      effects,
    );
    expect(setBoundConversationId).toHaveBeenCalledWith('conv-42');

    applyVoiceServerTextFrame(
      JSON.stringify({ type: 'transcript', final: false, text: 'Hello', utteranceId: 'u1' }),
      ctx,
      effects,
    );
    expect(setUserTranscript).toHaveBeenLastCalledWith('Hello');

    applyVoiceServerTextFrame(
      JSON.stringify({ type: 'transcript', final: true, text: 'Hello Phil', utteranceId: 'u1' }),
      ctx,
      effects,
    );
    expect(onUserUtteranceFinal).toHaveBeenCalledWith({ utteranceId: 'u1', text: 'Hello Phil' });
    expect(setIsThinking).toHaveBeenCalledWith(true);

    applyVoiceServerTextFrame(
      JSON.stringify({ type: 'reply_text', turnId: 't1', delta: 'Hi there.' }),
      ctx,
      effects,
    );
    expect(setAssistantTranscript).toHaveBeenLastCalledWith('Hi there.');
    expect(onAssistantReplyStream).toHaveBeenCalledWith({ turnId: 't1', text: 'Hi there.' });

    applyVoiceServerTextFrame(
      JSON.stringify({
        type: 'phil_frame',
        turnId: 't1',
        frame: { type: 'result', payload: { message: { text: 'Hi there.' } } },
      }),
      ctx,
      effects,
    );
    expect(onPhilFrame).toHaveBeenCalledTimes(1);
    expect(onAssistantTurnResult).toHaveBeenCalledWith({
      turnId: 't1',
      payload: { message: { text: 'Hi there.' } },
    });

    applyVoiceServerTextFrame(JSON.stringify({ type: 'state', state: 'thinking' }), ctx, effects);
    expect(setRelayState).toHaveBeenLastCalledWith('thinking');
    expect(setIsThinking).toHaveBeenLastCalledWith(true);

    applyVoiceServerTextFrame(JSON.stringify({ type: 'state', state: 'listening' }), ctx, effects);
    expect(setRelayState).toHaveBeenLastCalledWith('listening');
    expect(setIsThinking).toHaveBeenLastCalledWith(false);

    applyVoiceServerTextFrame(JSON.stringify({ type: 'state', state: 'speaking' }), ctx, effects);
    expect(setRelayState).toHaveBeenLastCalledWith('speaking');
    expect(setIsThinking).toHaveBeenLastCalledWith(false);

    applyVoiceServerTextFrame(
      JSON.stringify({ type: 'response.cancel', turnId: 't1', reason: 'barge_in' }),
      ctx,
      effects,
    );
    expect(cancelPlayback).toHaveBeenCalledTimes(1);

    applyVoiceServerTextFrame(
      JSON.stringify({ type: 'error', code: 'phil_failed', message: 'Temporary error' }),
      ctx,
      effects,
    );
    expect(setLiveError).toHaveBeenCalledWith('Temporary error');
    expect(ctx.lastServerError).toBe('Temporary error');
  });
});
