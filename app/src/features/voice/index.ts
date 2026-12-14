/**
 * @module features/voice
 *
 * Reusable voice primitives shared across surfaces (Phil composer, form fields,
 * map search): hold-to-talk dictation and an accessible mic button. See
 * docs/engineering/VOICE_INTEGRATION_PLAN.md (Phase 1).
 *
 * Import only via this barrel (no deep imports).
 */
export { useVoiceDictation } from './useVoiceDictation';
export type { UseVoiceDictationOptions, VoiceDictationApi } from './useVoiceDictation';
export { VoiceMicButton } from './VoiceMicButton';
export type { VoiceMicButtonProps } from './VoiceMicButton';
export { isVoiceDictationEnabled } from './flags';
