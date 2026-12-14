// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  primeVoiceAudioFromGesture,
  resetPrimedVoiceAudioForTests,
  takePrimedVoiceAudioContext,
} from './voiceGestureAudioUnlock';

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = 'suspended';
  sampleRate: number;
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });

  constructor(options?: AudioContextOptions) {
    this.sampleRate = options?.sampleRate ?? 48_000;
    FakeAudioContext.instances.push(this);
  }
}

describe('voiceGestureAudioUnlock', () => {
  beforeEach(() => {
    FakeAudioContext.instances = [];
    resetPrimedVoiceAudioForTests();
    vi.stubGlobal('AudioContext', FakeAudioContext);
  });

  afterEach(() => {
    resetPrimedVoiceAudioForTests();
    vi.unstubAllGlobals();
  });

  it('creates a 24 kHz AudioContext synchronously during user gesture and resumes without awaiting', () => {
    primeVoiceAudioFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].sampleRate).toBe(24_000);
    expect(FakeAudioContext.instances[0].resume).toHaveBeenCalledTimes(1);

    // Calling prime again reuses the existing non-closed context
    primeVoiceAudioFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].resume).toHaveBeenCalledTimes(2);

    const taken = takePrimedVoiceAudioContext();
    expect(taken).toBe(FakeAudioContext.instances[0]);
    expect(takePrimedVoiceAudioContext()).toBeNull();
  });

  it('recreates AudioContext if previous primed context was closed and falls back to webkitAudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);
    Object.defineProperty(window, 'webkitAudioContext', {
      configurable: true,
      writable: true,
      value: FakeAudioContext,
    });

    primeVoiceAudioFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
    FakeAudioContext.instances[0].state = 'closed';
    expect(takePrimedVoiceAudioContext()).toBeNull();

    FakeAudioContext.instances[0].resume.mockImplementationOnce(() =>
      Promise.reject(new Error('autoplay')),
    );
    primeVoiceAudioFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(2);
    expect(takePrimedVoiceAudioContext()).toBe(FakeAudioContext.instances[1]);

    delete (window as Window & { webkitAudioContext?: unknown }).webkitAudioContext;
  });

  it('no-ops gracefully when AudioContext is unavailable or constructor throws', () => {
    vi.stubGlobal('AudioContext', undefined);
    primeVoiceAudioFromGesture();
    expect(takePrimedVoiceAudioContext()).toBeNull();

    vi.stubGlobal(
      'AudioContext',
      class ThrowingAudioContext {
        constructor() {
          throw new Error('blocked');
        }
      },
    );
    expect(() => primeVoiceAudioFromGesture()).not.toThrow();
    expect(takePrimedVoiceAudioContext()).toBeNull();
  });
});
