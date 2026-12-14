// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  primeVoiceAudioFromGesture,
  resetPrimedVoiceAudioForTests,
} from './voiceGestureAudioUnlock';
import { float32ToPcm16Buffer } from './xaiPcm';
import { PhilVoicePlaybackScheduler, XaiPcmPlaybackScheduler } from './xaiPlaybackScheduler';

interface FakeBufferSource {
  buffer: { duration: number; getChannelData: (ch: number) => Float32Array } | null;
  onended: (() => void) | null;
  startedAt: number | null;
  stopped: boolean;
  disconnected: boolean;
  connect: ReturnType<typeof vi.fn>;
  start: (when?: number) => void;
  stop: () => void;
  disconnect: () => void;
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: 'running' | 'suspended' = 'suspended';
  currentTime = 1.0;
  destination = {};
  sources: FakeBufferSource[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  close = vi.fn(async () => {});

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createBuffer(_channels: number, length: number, sampleRate: number) {
    const channel = new Float32Array(length);
    return {
      duration: length / sampleRate,
      getChannelData: () => channel,
    };
  }

  createBufferSource(): FakeBufferSource {
    const source: FakeBufferSource = {
      buffer: null,
      onended: null,
      startedAt: null,
      stopped: false,
      disconnected: false,
      connect: vi.fn(),
      start(when = 0) {
        this.startedAt = when;
      },
      stop() {
        this.stopped = true;
      },
      disconnect() {
        this.disconnected = true;
      },
    };
    this.sources.push(source);
    return source;
  }
}

describe('PhilVoicePlaybackScheduler', () => {
  beforeEach(() => {
    resetPrimedVoiceAudioForTests();
    FakeAudioContext.instances = [];
    vi.stubGlobal('AudioContext', FakeAudioContext);
  });

  afterEach(() => {
    resetPrimedVoiceAudioForTests();
    vi.unstubAllGlobals();
  });

  it('exports PhilVoicePlaybackScheduler alias for XaiPcmPlaybackScheduler', () => {
    expect(PhilVoicePlaybackScheduler).toBe(XaiPcmPlaybackScheduler);
  });

  it('schedules binary 24 kHz PCM16 buffers gaplessly and cleans up ended nodes', async () => {
    const scheduler = new PhilVoicePlaybackScheduler();
    await scheduler.ensureContext();
    scheduler.resetSchedule();

    const ctx = FakeAudioContext.instances[0];
    expect(ctx.resume).toHaveBeenCalledTimes(1);

    const chunkA = float32ToPcm16Buffer(new Float32Array(2400).fill(0.5), 24_000, 24_000); // 0.1s
    const chunkB = float32ToPcm16Buffer(new Float32Array(4800).fill(-0.25), 24_000, 24_000); // 0.2s

    scheduler.enqueuePcm16Buffer(chunkA);
    scheduler.enqueuePcm16Buffer(chunkB);

    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources[0].startedAt).toBeCloseTo(1.0, 5);
    expect(ctx.sources[1].startedAt).toBeCloseTo(1.1, 5);

    // Trigger natural completion of first chunk
    ctx.sources[0].onended?.();
    expect(ctx.sources[0].disconnected).toBe(true);
  });

  it('cancels all playing or queued AudioBufferSourceNodes immediately on cancelPlayback', async () => {
    const scheduler = new PhilVoicePlaybackScheduler();
    await scheduler.ensureContext();
    scheduler.resetSchedule();

    const ctx = FakeAudioContext.instances[0];
    const chunk = float32ToPcm16Buffer(new Float32Array(2400).fill(0.4), 24_000, 24_000); // 0.1s

    scheduler.enqueuePcm16Buffer(chunk);
    scheduler.enqueuePcm16Buffer(chunk);
    expect(ctx.sources).toHaveLength(2);

    ctx.currentTime = 1.05;
    scheduler.cancelPlayback();

    expect(ctx.sources[0].stopped).toBe(true);
    expect(ctx.sources[0].disconnected).toBe(true);
    expect(ctx.sources[1].stopped).toBe(true);
    expect(ctx.sources[1].disconnected).toBe(true);

    // Next chunk after cancel schedules from currentTime (1.05), not old tail (1.20)
    scheduler.enqueuePcm16Buffer(chunk);
    expect(ctx.sources[2].startedAt).toBeCloseTo(1.05, 5);

    await scheduler.close();
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it('adopts a gesture-primed AudioContext and never hangs when resume() pends forever', async () => {
    primeVoiceAudioFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
    const primed = FakeAudioContext.instances[0];
    primed.state = 'suspended';
    primed.resume.mockImplementation(() => new Promise<void>(() => {}));

    const scheduler = new PhilVoicePlaybackScheduler();
    const resolvedCtx = await scheduler.ensureContext();
    expect(resolvedCtx).toBe(primed);
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(primed.resume).toHaveBeenCalledTimes(2);

    const chunk = float32ToPcm16Buffer(new Float32Array(2400).fill(0.25), 24_000, 24_000);
    scheduler.enqueuePcm16Buffer(chunk);
    expect(primed.resume).toHaveBeenCalledTimes(3);
    expect(primed.sources).toHaveLength(1);
  });
});
