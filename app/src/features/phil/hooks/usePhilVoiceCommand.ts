import { useCallback, useEffect, useRef } from 'react';
import { isVoiceDictationEnabled, useVoiceDictation } from '@features/voice';
import { matchesVoiceCommandChord } from '../constants/philVoice';
import { usePhilVoiceEntitlement } from './usePhilVoiceEntitlement';
import type { PhilWorkspaceShellProps } from '../philWorkspaceShellTypes';

type UsePhilVoiceCommandParams = {
  /** Shell send fn; voice submits via `promptOverride` through the normal queue + governance path. */
  handleSend: PhilWorkspaceShellProps['handleSend'];
  /** Live canvas context, mirrored from `handlePrimarySend` so voice turns carry the same source. */
  canvasContextRef: PhilWorkspaceShellProps['canvasContextRef'];
  /** Suppress capture (e.g. read-only shared thread). */
  disabled?: boolean;
  /** Fired when the chord is pressed without Verified entitlement. */
  onTeaserAttempt?: () => void;
  /** Fired when entitled but the browser lacks Web Speech support. */
  onUnsupportedBrowser?: () => void;
};

export type PhilVoiceCommandApi = {
  /** True while capturing microphone speech. */
  isListening: boolean;
  /** True when the feature can run (flag on + browser supports Web Speech). */
  available: boolean;
};

/**
 * Global push-to-talk for Phil. Binds the Cmd/Ctrl+; chord (anywhere in the
 * dashboard) to the shared `useVoiceDictation` primitive (Layer 1 / Web Speech,
 * no provider cost), then auto-submits the finished transcript through Phil's
 * normal send path. The transcript therefore inherits the full v3 action surface:
 * navigation and reads run immediately, while every write drafts a governed
 * approval work item, so a misheard command can never silently mutate data.
 *
 * Dark until `VITE_VOICE_DICTATION=1`; tier-gated to Verified to match the
 * composer mic. See docs/engineering/VOICE_INTEGRATION_PLAN.md.
 */
export function usePhilVoiceCommand({
  handleSend,
  canvasContextRef,
  disabled = false,
  onTeaserAttempt,
  onUnsupportedBrowser,
}: UsePhilVoiceCommandParams): PhilVoiceCommandApi {
  const flagEnabled = isVoiceDictationEnabled();
  const { voiceEntitled } = usePhilVoiceEntitlement();
  const transcriptRef = useRef('');
  const wasListeningRef = useRef(false);

  const submitVoiceCommand = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const ctx = canvasContextRef.current;
      handleSend({
        promptOverride: trimmed,
        sourceContext: ctx?.activeCampaignId ? { jobId: 'campaign_launch' } : null,
      });
    },
    [canvasContextRef, handleSend],
  );

  const appendTranscript = useCallback((text: string) => {
    const chunk = text.trim();
    if (!chunk) return;
    transcriptRef.current = transcriptRef.current ? `${transcriptRef.current} ${chunk}` : chunk;
  }, []);

  const { isListening, speechSupported, start, stopListening } = useVoiceDictation(
    appendTranscript,
    {
      disabled: disabled || !flagEnabled,
      enabled: voiceEntitled,
      onBlocked: onTeaserAttempt,
      onUnsupported: onUnsupportedBrowser,
    },
  );

  // Flush the captured transcript on the listening true -> false transition
  // (Web Speech ends on silence, or the user taps the chord again).
  useEffect(() => {
    if (wasListeningRef.current && !isListening) {
      const text = transcriptRef.current;
      transcriptRef.current = '';
      submitVoiceCommand(text);
    }
    wasListeningRef.current = isListening;
  }, [isListening, submitVoiceCommand]);

  // Global chord binding. Rebinds on `isListening` so the toggle reads fresh state.
  useEffect(() => {
    if (!flagEnabled || disabled) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesVoiceCommandChord(event)) return;
      event.preventDefault();
      if (isListening) stopListening();
      else start();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flagEnabled, disabled, isListening, start, stopListening]);

  return { isListening, available: flagEnabled && speechSupported };
}
