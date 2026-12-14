/**
 * Live voice is open to Plus and above (`plus` in
 * `src/config/tier-limits.manifest.json` tierRank). Each tier carries a
 * `philVoice` cap in that manifest (monthly minutes, per-session seconds); the
 * `phil-voice-token` Edge function enforces the same entitlement server-side.
 */
export const PHIL_VOICE_MIN_TIER = 'plus' as const;

export const PHIL_VOICE_UPGRADE_PRIMARY =
  'High-quality voice is still expensive to run in a way we are proud to offer nonprofits. To use voice with Phil, please upgrade to the Plus plan or above. When provider costs fall for us, we will lower pricing where we can.';

export const PHIL_VOICE_BROWSER_NOTICE =
  'Voice input is not available in this browser. Try the latest Chrome, Edge, or Safari.';

export const PHIL_VOICE_PRICING_HREF = 'https://mindlight.studio/pricing';

export const PHIL_VOICE_PRICING_LINK_LABEL = 'View plans on mindlight.studio';

/** User accepted Mind Light AWS voice processing. */
export const PHIL_VOICE_CONSENT_STORAGE_KEY = 'ml_phil_voice_consent_v1';

/** Selected voice persona ('phil' | 'philipa') persisted in localStorage. */
export const PHIL_VOICE_PERSONA_STORAGE_KEY = 'ml_phil_voice_persona_v1';

let orgVoiceBeaconOverride = false;

export function setOrgPhilVoiceBeaconOverride(enabled: boolean): void {
  orgVoiceBeaconOverride = enabled;
}

export function readPhilVoiceConsentFromStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PHIL_VOICE_CONSENT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Build-time override to enable live voice (`VITE_PHIL_XAI_VOICE=1`). Per-org rollout uses `phil.live_voice`. */
export function isPhilXaiVoiceFeatureEnabled(): boolean {
  try {
    return import.meta.env.VITE_PHIL_XAI_VOICE === '1';
  } catch {
    return false;
  }
}

/**
 * The voice beacon: a lit gold and silver globe in place of the pill bar's mic
 * (the Voice Phil canvas, 2026-11-27). Dark until `VITE_PHIL_VOICE_BEACON=1`;
 * with the flag off the bar keeps its mic and stop icons.
 */
export function isPhilVoiceBeaconEnabled(): boolean {
  try {
    return orgVoiceBeaconOverride || import.meta.env.VITE_PHIL_VOICE_BEACON === '1';
  } catch {
    return orgVoiceBeaconOverride;
  }
}

export const PHIL_VOICE_CONSENT_EXPLAINER =
  "Live voice transcribes your speech and speaks Phil's replies on Mind Light AWS infrastructure (Amazon Transcribe and Amazon Polly). By continuing you agree to this processing under our terms for mindlight.studio.";

export const PHIL_XAI_VOICE_MODEL = 'grok-voice-think-fast-1.0';

/**
 * Global push-to-talk chord for hands-free Phil voice commands: Cmd+; (mac) /
 * Ctrl+; (Windows/Linux). Two keys, unclaimed by major browsers and the OS, and
 * clear of VoiceOver (which owns Ctrl+Option) and the Cmd/Ctrl+K skill palette.
 * `;` is stable under Cmd (Option-combos mutate `event.key`). Rebind by editing
 * `VOICE_COMMAND_CHORD_KEY`.
 */
export const VOICE_COMMAND_CHORD_KEY = ';';

/** Human-readable chord label for UI hints. */
export const VOICE_COMMAND_CHORD_LABEL = '⌘;';

/** True when a keydown event matches the voice-command push-to-talk chord. */
export function matchesVoiceCommandChord(event: KeyboardEvent): boolean {
  return (
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    !event.altKey &&
    event.key === VOICE_COMMAND_CHORD_KEY
  );
}

/**
 * Push-to-talk key for arming Phil voice from the collapsed island capsule
 * (works with the sheet closed, unlike the in-sheet chord above). Function
 * keys are unclaimed across the app; F1/F3/F5/F11/F12 belong to the browser
 * or OS (help, find, reload, fullscreen, devtools), so F6 is the lowest free
 * key that is safe to preventDefault. Same selection standard as
 * `VOICE_COMMAND_CHORD_KEY`. Rebind by editing `VOICE_PUSH_TO_TALK_KEY`.
 */
export const VOICE_PUSH_TO_TALK_KEY = 'F6';

/** Human-readable push-to-talk key label for UI hints. */
export const VOICE_PUSH_TO_TALK_LABEL = 'F6';

/** True when a keydown event is a bare F6 (no modifiers). */
export function matchesVoicePushToTalkKey(event: KeyboardEvent): boolean {
  return (
    event.key === VOICE_PUSH_TO_TALK_KEY &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}
