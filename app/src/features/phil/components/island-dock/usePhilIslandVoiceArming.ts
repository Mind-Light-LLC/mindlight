import { useCallback, useEffect, useRef, useState } from 'react';
import { isVoiceDictationEnabled, useVoiceDictation } from '@features/voice';
import { matchesVoicePushToTalkKey } from '../../constants/philVoice';
import { storePhilHandoff } from '../../hooks/philHandoff';
import { usePhilVoiceEntitlement } from '../../hooks/usePhilVoiceEntitlement';
import { canonicalizeSkillCallout, type VoiceSkillCandidate } from '../../utils/voiceSkillCallout';

/**
 * True when focus is in an editable field, so F6 should type, not arm.
 * Replicates the skill palette's convention locally; the helper is not
 * exported from `@features/skills` and a deep import would cross the
 * feature boundary.
 */
const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
};

export type UsePhilIslandVoiceArmingParams = {
  /** Sheet open state; the F6 listener is active only while the sheet is closed. */
  open: boolean;
  /** Raises the sheet after the handoff is stored. */
  onOpenChange: (open: boolean) => void;
  /** Skill list for call-out canonicalization; derived, never hardcoded. */
  skills: ReadonlyArray<VoiceSkillCandidate>;
};

export type PhilIslandVoiceArmingApi = {
  /** True while capturing (drives `data-listening` and the transcript card). */
  isArmed: boolean;
  /** Live capture text: finals so far plus the current interim chunk. */
  interimTranscript: string;
  /** Flag on + entitled + browser supports Web Speech. */
  available: boolean;
  /**
   * Start a capture, or stop the one in flight (which submits it). The bar's
   * mic and stop buttons call this; F6 does the same from the keyboard.
   */
  toggle: () => void;
};

/**
 * Dock-level F6 push-to-talk for the collapsed Phil pill. Arms a continuous
 * interim-results dictation session; a second F6 (or end-of-speech) submits
 * the canonicalized transcript through the sessionStorage handoff, which the
 * island `PhilView` consumes on mount and auto-sends via the governed
 * phil path. Escape cancels without submitting; unmount while armed
 * discards the pending transcript (spec decision 8).
 *
 * Dark until `VITE_VOICE_DICTATION=1`; sub-Verified workspaces get a silent
 * no-op (no new teaser UI in this cell).
 */
export function usePhilIslandVoiceArming({
  open,
  onOpenChange,
  skills,
}: UsePhilIslandVoiceArmingParams): PhilIslandVoiceArmingApi {
  const flagEnabled = isVoiceDictationEnabled();
  const { voiceEntitled } = usePhilVoiceEntitlement();

  const finalsRef = useRef('');
  const cancelledRef = useRef(false);
  const wasListeningRef = useRef(false);
  const [finals, setFinals] = useState('');
  const [interim, setInterim] = useState('');

  // Latest-value refs so the submit effect never rebinds mid-capture.
  const skillsRef = useRef(skills);
  skillsRef.current = skills;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const appendFinal = useCallback((text: string) => {
    const chunk = text.trim();
    if (!chunk) return;
    finalsRef.current = finalsRef.current ? `${finalsRef.current} ${chunk}` : chunk;
    setFinals(finalsRef.current);
  }, []);

  const { isListening, speechSupported, start, stopListening } = useVoiceDictation(appendFinal, {
    disabled: !flagEnabled,
    enabled: voiceEntitled,
    interimResults: true,
    continuous: true,
    onInterimTranscript: setInterim,
  });

  // Flush on the listening true -> false transition (second F6, Escape,
  // end-of-speech silence, or a recognizer error that ends the session).
  useEffect(() => {
    if (wasListeningRef.current && !isListening) {
      const raw = finalsRef.current.trim();
      const cancelled = cancelledRef.current;
      finalsRef.current = '';
      cancelledRef.current = false;
      setFinals('');
      setInterim('');
      if (!cancelled && raw) {
        const { text } = canonicalizeSkillCallout(raw, skillsRef.current);
        storePhilHandoff({ prompt: text, submitImmediately: true });
        onOpenChangeRef.current(true);
      }
    }
    wasListeningRef.current = isListening;
  }, [isListening]);

  // Opening the sheet while armed (capsule click, rail button) cancels the
  // capture: the user chose to click, not to send, and an uncontrolled
  // session would otherwise write a stale handoff after PhilView has already
  // mounted, priming a surprise auto-submit on a later sheet open.
  useEffect(() => {
    if (open && isListening) {
      cancelledRef.current = true;
      stopListening();
    }
  }, [open, isListening, stopListening]);

  // The global key binding, registered only while the sheet is closed and the
  // flag is on. Flag off means no listener at all (zero behavior change).
  useEffect(() => {
    if (!flagEnabled || open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (matchesVoicePushToTalkKey(event)) {
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        if (isListening) stopListening();
        else start();
        return;
      }
      if (event.key === 'Escape' && isListening) {
        event.preventDefault();
        cancelledRef.current = true;
        stopListening();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flagEnabled, open, isListening, start, stopListening]);

  const available = flagEnabled && voiceEntitled && speechSupported;
  const toggle = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    if (available) start();
  }, [available, isListening, start, stopListening]);

  const display = [finals, interim].filter(Boolean).join(' ');
  return {
    isArmed: isListening,
    interimTranscript: display,
    available,
    toggle,
  };
}
