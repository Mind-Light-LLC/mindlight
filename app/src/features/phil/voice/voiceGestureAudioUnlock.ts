type AudioContextConstructor = new (contextOptions?: AudioContextOptions) => AudioContext;

const VOICE_PCM_SAMPLE_RATE_HZ = 24_000;

let primedCtx: AudioContext | null = null;

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window &
    typeof globalThis & {
      webkitAudioContext?: AudioContextConstructor;
    };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function primeVoiceAudioFromGesture(): void {
  const AudioCtx = resolveAudioContextConstructor();
  if (!AudioCtx) return;
  try {
    if (!primedCtx || primedCtx.state === 'closed') {
      primedCtx = new AudioCtx({ sampleRate: VOICE_PCM_SAMPLE_RATE_HZ });
    }
    if (primedCtx.state === 'suspended') {
      const resumed = primedCtx.resume();
      if (resumed && typeof resumed.catch === 'function') {
        void resumed.catch(() => {});
      }
    }
  } catch {
    primedCtx = null;
  }
}

export function takePrimedVoiceAudioContext(): AudioContext | null {
  if (!primedCtx || primedCtx.state === 'closed') {
    primedCtx = null;
    return null;
  }
  const ctx = primedCtx;
  primedCtx = null;
  return ctx;
}

export function resetPrimedVoiceAudioForTests(): void {
  if (primedCtx && primedCtx.state !== 'closed') {
    try {
      const closed = primedCtx.close();
      if (closed && typeof closed.catch === 'function') {
        void closed.catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }
  primedCtx = null;
}
