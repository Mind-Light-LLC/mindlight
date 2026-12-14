import { takePrimedVoiceAudioContext } from './voiceGestureAudioUnlock';
import { base64ToPcm16Le, pcm16LeBufferToInt16, VOICE_PCM_SAMPLE_RATE_HZ } from './xaiPcm';

const PLAYBACK_HZ = VOICE_PCM_SAMPLE_RATE_HZ;

function fireAndForgetResume(ctx: AudioContext): void {
  if (ctx.state !== 'suspended') return;
  const resumed = ctx.resume();
  if (resumed && typeof resumed.catch === 'function') {
    void resumed.catch(() => {});
  }
}

/**
 * Schedules decoded 24 kHz mono PCM16 chunks for gapless playback and supports
 * immediate barge-in cancellation of all queued or playing source nodes.
 */
export class XaiPcmPlaybackScheduler {
  private ctx: AudioContext | null = null;

  private nextTime = 0;

  private readonly activeSources = new Set<AudioBufferSourceNode>();

  async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      this.ctx = takePrimedVoiceAudioContext() ?? new AudioContext({ sampleRate: PLAYBACK_HZ });
    }
    fireAndForgetResume(this.ctx);
    return this.ctx;
  }

  private schedulePcmSamples(pcm: Int16Array): void {
    if (!this.ctx || pcm.length === 0) return;
    fireAndForgetResume(this.ctx);

    const buffer = this.ctx.createBuffer(1, pcm.length, PLAYBACK_HZ);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) {
      ch[i] = pcm[i] / 32768;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.ctx.destination);
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    };

    const t = Math.max(this.nextTime, this.ctx.currentTime);
    src.start(t);
    this.nextTime = t + buffer.duration;
  }

  enqueuePcm16Buffer(buf: ArrayBuffer): void {
    if (!this.ctx || buf.byteLength < 2) return;
    const pcm = pcm16LeBufferToInt16(buf);
    this.schedulePcmSamples(pcm);
  }

  enqueueBase64Pcm16(b64: string): void {
    if (!this.ctx || !b64) return;
    let pcm: Int16Array;
    try {
      pcm = base64ToPcm16Le(b64);
    } catch {
      return;
    }
    this.schedulePcmSamples(pcm);
  }

  cancelPlayback(): void {
    const sources = Array.from(this.activeSources);
    this.activeSources.clear();
    for (const src of sources) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* ignore */
      }
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.resetSchedule();
  }

  resetSchedule(): void {
    if (this.ctx) {
      this.nextTime = this.ctx.currentTime;
    } else {
      this.nextTime = 0;
    }
  }

  async close(): Promise<void> {
    this.cancelPlayback();
    try {
      await this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
    this.nextTime = 0;
  }
}

export { XaiPcmPlaybackScheduler as PhilVoicePlaybackScheduler };
