import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MESSAGE_BUBBLE_TONE,
  MESSAGE_BUBBLE_TONES,
  isMessageBubbleTone,
  readStoredMessageBubbleTone,
  setMessageBubbleTone,
  useMessageBubbleTone,
} from './useMessageBubbleTone';

/**
 * The person's own message bubble is a choice under Settings > Appearance
 * (DR-002/A5, 2026-11-12). The default is the warm tint, not the solid ink
 * the founder asked to be rid of, and the picker and every open thread share
 * one store, so a change repaints the conversation without a reload.
 */
const KEY = 'ml-message-bubble-tone';

afterEach(() => {
  vi.restoreAllMocks();
  act(() => setMessageBubbleTone(DEFAULT_MESSAGE_BUBBLE_TONE));
  window.localStorage.clear();
});

describe('useMessageBubbleTone', () => {
  it('starts on the warm tint, not solid ink', () => {
    const { result } = renderHook(() => useMessageBubbleTone());
    expect(DEFAULT_MESSAGE_BUBBLE_TONE).toBe('warm');
    expect(result.current[0]).toBe('warm');
  });

  it('persists a choice and repaints every consumer at once', () => {
    const picker = renderHook(() => useMessageBubbleTone());
    const thread = renderHook(() => useMessageBubbleTone());
    act(() => picker.result.current[1]('solid'));
    expect(thread.result.current[0]).toBe('solid');
    expect(window.localStorage.getItem(KEY)).toBe('solid');
  });

  it('keeps the choice for the session when storage refuses to save it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    const { result } = renderHook(() => useMessageBubbleTone());
    act(() => result.current[1]('paper'));
    expect(result.current[0]).toBe('paper');
  });
});

describe('readStoredMessageBubbleTone', () => {
  it('reads a stored tone', () => {
    window.localStorage.setItem(KEY, 'paper');
    expect(readStoredMessageBubbleTone()).toBe('paper');
  });

  it('falls back to warm for a value it does not know, or for blocked storage', () => {
    window.localStorage.setItem(KEY, 'black');
    expect(readStoredMessageBubbleTone()).toBe('warm');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    expect(readStoredMessageBubbleTone()).toBe('warm');
  });
});

describe('the tone list', () => {
  it('offers exactly warm, paper and solid', () => {
    expect(MESSAGE_BUBBLE_TONES).toEqual(['warm', 'paper', 'solid']);
    expect(MESSAGE_BUBBLE_TONES.every(isMessageBubbleTone)).toBe(true);
    expect(isMessageBubbleTone('ink')).toBe(false);
    expect(isMessageBubbleTone(null)).toBe(false);
  });
});
