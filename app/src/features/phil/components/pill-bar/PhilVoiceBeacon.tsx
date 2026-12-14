import React from 'react';
import { AlertCircle, Hand, Lock, type LucideIcon } from 'lucide-react';
import { isBeaconLive, type PhilVoiceBeaconState } from './philVoiceBeaconState';
import styles from './philVoiceBeacon.module.css';

type BadgeTone = 'info' | 'attention' | 'danger' | 'neutral';
type HaloTone = 'breathe' | 'flash' | 'cool' | 'amber';

const BADGES: Partial<Record<PhilVoiceBeaconState, { icon: LucideIcon; tone: BadgeTone }>> = {
  paused: { icon: Hand, tone: 'info' },
  attention: { icon: Lock, tone: 'attention' },
  error: { icon: AlertCircle, tone: 'danger' },
  locked: { icon: Lock, tone: 'neutral' },
};

const HALOS: Partial<Record<PhilVoiceBeaconState, HaloTone>> = {
  listening: 'breathe',
  speaking: 'flash',
  driving: 'flash',
  paused: 'cool',
  attention: 'amber',
};

const WAVES = 3;
const SPARKS = 6;

export interface PhilVoiceBeaconProps {
  state: PhilVoiceBeaconState;
}

/**
 * The voice beacon: a faceted gold and silver globe that sits in the pill
 * bar's voice button. Its motion says what voice is doing (light waves while
 * listening, a pulsing ring while Phil speaks, a lighthouse beam while Phil
 * drives the app) and stops under reduced motion with every state still
 * readable from colour and badge. Decorative only: the button around it
 * carries the label and pressed state.
 */
export function PhilVoiceBeacon({ state }: PhilVoiceBeaconProps) {
  const live = isBeaconLive(state);
  const halo = HALOS[state];
  const badge = BADGES[state];
  const BadgeIcon = badge?.icon;

  return (
    <span
      className={styles.beacon}
      data-state={state}
      data-live={live ? 'true' : 'false'}
      aria-hidden="true"
      data-testid="phil-voice-beacon"
    >
      {state === 'driving' ? <span className={styles.beam} data-testid="phil-voice-beam" /> : null}
      {halo ? <span className={styles.halo} data-tone={halo} /> : null}
      {live
        ? Array.from({ length: WAVES }, (_, index) => (
            <span
              key={`wave-${index}`}
              className={styles.wave}
              data-i={index}
              data-testid="phil-voice-wave"
            />
          ))
        : null}
      {state === 'connecting' ? <span className={styles.wave} data-slow="true" /> : null}
      {state === 'speaking' || state === 'driving' ? (
        <span className={styles.ring} data-testid="phil-voice-ring" />
      ) : null}
      <span className={styles.globe} data-tone={live ? 'gold' : 'silver'}>
        <span className={styles.facets} />
        <span className={styles.sheen} />
      </span>
      {live
        ? Array.from({ length: SPARKS }, (_, index) => (
            <span key={`spark-${index}`} className={styles.spark} data-i={index} />
          ))
        : null}
      {badge && BadgeIcon ? (
        <span className={styles.badge} data-tone={badge.tone} data-testid="phil-voice-badge">
          <BadgeIcon size={9} strokeWidth={2.75} aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}
