import { useVoiceDictation } from '@features/voice';

type UsePhilVoiceInputOptions = {
  disabled?: boolean;
  /** When false, recognition does not start; `onTeaserAttempt` runs on toggle instead. */
  voiceEntitled?: boolean;
  onTeaserAttempt?: () => void;
  /** Fired when entitled but Web Speech API is unavailable. */
  onUnsupportedBrowser?: () => void;
};

/**
 * Phil composer dictation. Thin wrapper over the shared `useVoiceDictation`
 * primitive (`@features/voice`), preserving Phil's entitlement-teaser API so
 * existing callers are unchanged. New surfaces should use `useVoiceDictation`
 * directly.
 */
export const usePhilVoiceInput = (
  appendTranscript: (text: string) => void,
  {
    disabled = false,
    voiceEntitled = true,
    onTeaserAttempt,
    onUnsupportedBrowser,
  }: UsePhilVoiceInputOptions = {},
) =>
  useVoiceDictation(appendTranscript, {
    disabled,
    enabled: voiceEntitled,
    onBlocked: onTeaserAttempt,
    onUnsupported: onUnsupportedBrowser,
  });
