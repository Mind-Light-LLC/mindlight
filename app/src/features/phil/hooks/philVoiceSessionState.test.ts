import { describe, expect, it } from 'vitest';
import {
  computeCallStage,
  createInitialVoiceFrameContext,
  TOKEN_MISMATCH_CLOSE_CODE,
} from './philVoiceSessionState';

describe('philVoiceSessionState', () => {
  it('exports the sovereign voice token mismatch close code', () => {
    expect(TOKEN_MISMATCH_CLOSE_CODE).toBe(4401);
  });

  describe('computeCallStage', () => {
    it('prioritizes error when liveStatus or relayState is error', () => {
      expect(computeCallStage('error', 'listening', false, false)).toBe('error');
      expect(computeCallStage('live', 'error', true, true)).toBe('error');
    });

    it('returns connecting when liveStatus or relayState is connecting', () => {
      expect(computeCallStage('connecting', 'idle', false, false)).toBe('connecting');
      expect(computeCallStage('live', 'connecting', false, true)).toBe('connecting');
    });

    it('returns idle when liveStatus is idle and relay is not connecting or errored', () => {
      expect(computeCallStage('idle', 'listening', true, true)).toBe('idle');
    });

    it('prioritizes speaking over thinking and muted when live', () => {
      expect(computeCallStage('live', 'speaking', true, true)).toBe('speaking');
    });

    it('returns thinking when relayState is thinking or local isThinking is true', () => {
      expect(computeCallStage('live', 'thinking', false, true)).toBe('thinking');
      expect(computeCallStage('live', 'listening', true, true)).toBe('thinking');
    });

    it('returns muted or listening when live and neither speaking nor thinking', () => {
      expect(computeCallStage('live', 'listening', false, true)).toBe('muted');
      expect(computeCallStage('live', 'listening', false, false)).toBe('listening');
    });
  });

  describe('createInitialVoiceFrameContext', () => {
    it('creates an empty, isolated frame session context', () => {
      const first = createInitialVoiceFrameContext();
      const second = createInitialVoiceFrameContext();

      expect(first).toEqual({
        finalUtterances: [],
        partialUtterances: new Map(),
        hasAssistantReplied: false,
        assistantTranscript: '',
        activeReplyTurnId: null,
        lastServerError: null,
      });

      first.finalUtterances.push('Hello Phil');
      first.partialUtterances.set('u1', 'Hello');
      expect(second.finalUtterances).toEqual([]);
      expect(second.partialUtterances.size).toBe(0);
    });
  });
});
