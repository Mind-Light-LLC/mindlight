import { useWorkspace } from '@contexts/WorkspaceContext';
import { PHIL_VOICE_MIN_TIER } from '../constants/philVoice';

/**
 * Whether the current workspace may use Phil voice capture (and future voice playback).
 * Entitled at `PHIL_VOICE_MIN_TIER` (Plus) and above, mirroring the Edge mint gate.
 * Honors `canBypassTierLimits` the same way other premium checks do in dashboard code.
 */
type MeetsTierRequirement = (requiredTier: string) => boolean;

export function usePhilVoiceEntitlement(): { voiceEntitled: boolean } {
  const workspace = useWorkspace();
  const canBypassTierLimits = Boolean(workspace.canBypassTierLimits);
  const meetsTierRequirement = workspace.meetsTierRequirement;
  const meetsVoiceTier =
    typeof meetsTierRequirement === 'function'
      ? Boolean((meetsTierRequirement as MeetsTierRequirement)(PHIL_VOICE_MIN_TIER))
      : false;
  const voiceEntitled = canBypassTierLimits || meetsVoiceTier;
  return { voiceEntitled };
}
