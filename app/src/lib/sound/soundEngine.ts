/**
 * @module soundEngine
 *
 * Lightweight UI sound effects synthesized with the Web Audio API — no audio
 * assets shipped. Distinct short chimes per event type keep the bundle at zero
 * added bytes and reuse the same AudioContext approach as Phil's voice feature.
 *
 * React-decoupled on purpose: the enabled flag is cached in-module (mirrored to
 * localStorage) so any call site — Toast, donations, approvals — can call
 * {@link playSound} without a provider in scope. {@link SoundProvider} manages
 * the settings toggle and writes the same preference through here.
 */

const STORAGE_KEY = 'mindlight_ui_sound_enabled';

/** Semantic sound events. Maps 1:1 onto toast types plus a couple of extras. */
export type SoundType = 'success' | 'error' | 'warning' | 'info' | 'notify' | 'send';

function readInitialEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    // Default ON — sound is opt-out, only `'false'` disables it.
    return raw !== 'false';
  } catch {
    return true;
  }
}

/** In-memory source of truth so playback never touches localStorage on the hot path. */
let enabled = readInitialEnabled();

export function isSoundEnabled(): boolean {
  return enabled;
}

/** Persist + cache the preference. Called by the settings toggle. */
export function setSoundEnabledPref(next: boolean): void {
  enabled = next;
  try {
    localStorage.setItem(STORAGE_KEY, next ? 'true' : 'false');
  } catch {
    /* private mode — keep the in-memory value */
  }
}

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    try {
      audioContext = new Ctor();
    } catch {
      return null;
    }
  }
  return audioContext;
}

type Tone = {
  /** Frequencies played in sequence (a tiny two-note motif reads as intentional). */
  notes: number[];
  /** Seconds each note sustains. */
  noteDuration: number;
  /** Oscillator shape — `sine`/`triangle` stay soft, `square` reads sharper. */
  wave: OscillatorType;
  /** Peak gain (0–1). Kept low so effects sit under the UI, never startling. */
  gain: number;
};

/** Musical, non-fatiguing motifs. Ascending = positive, descending = negative. */
const TONES: Record<SoundType, Tone> = {
  // C6 → G6, bright and rising
  success: { notes: [1046.5, 1568.0], noteDuration: 0.09, wave: 'triangle', gain: 0.08 },
  // A4 → E4, low descending buzz
  error: { notes: [440.0, 329.6], noteDuration: 0.12, wave: 'square', gain: 0.06 },
  // F5 held, neutral alert
  warning: { notes: [698.5, 698.5], noteDuration: 0.1, wave: 'triangle', gain: 0.06 },
  // E6 single soft ping
  info: { notes: [1318.5], noteDuration: 0.08, wave: 'sine', gain: 0.05 },
  // G5 → C6 gentle chime
  notify: { notes: [784.0, 1046.5], noteDuration: 0.08, wave: 'sine', gain: 0.06 },
  // C6 quick blip for "sent"
  send: { notes: [1046.5], noteDuration: 0.06, wave: 'sine', gain: 0.05 },
};

/**
 * Play the chime for a semantic event. No-ops silently when sound is disabled,
 * Web Audio is unavailable, or the context is blocked by autoplay policy.
 * Safe to call from any UI event handler.
 */
export function playSound(type: SoundType): void {
  if (!enabled) return;

  const ctx = getContext();
  if (!ctx) return;

  // Browsers suspend the context until a user gesture; resume is a no-op once running.
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const tone = TONES[type];
  const now = ctx.currentTime;

  tone.notes.forEach((freq, index) => {
    const start = now + index * tone.noteDuration;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = tone.wave;
    osc.frequency.setValueAtTime(freq, start);

    // Fast attack, smooth exponential release — avoids clicks and harshness.
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(tone.gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + tone.noteDuration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + tone.noteDuration + 0.02);
  });
}
