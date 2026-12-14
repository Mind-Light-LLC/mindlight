import { Mic } from 'lucide-react';
import { VOICE_PUSH_TO_TALK_LABEL } from '../../constants/philVoice';
import styles from './islandDock.module.css';

export interface IslandVoiceTranscriptProps {
  /** True while push-to-talk is capturing. */
  active: boolean;
  /** Live capture text (finals plus interim); the placeholder shows when empty. */
  text: string;
}

/**
 * The live capture card above the capsule while push-to-talk is armed. It is
 * the listening affordance on every surface, including ones that hide the
 * capsule like the Team tab (spec decision 4), so it renders independently
 * of the pill.
 */
export function IslandVoiceTranscript({ active, text }: IslandVoiceTranscriptProps) {
  if (!active) return null;
  return (
    <div
      className={styles.voiceTranscript}
      role="status"
      aria-live="polite"
      data-testid="phil-island-voice-transcript"
    >
      <Mic size={13} aria-hidden="true" className={styles.voiceTranscriptIcon} />
      <span className={styles.voiceTranscriptText}>
        {text || `Listening. Press ${VOICE_PUSH_TO_TALK_LABEL} again to send.`}
      </span>
    </div>
  );
}
