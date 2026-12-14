import { describe, expect, it } from 'vitest';
import {
  isBeaconLive,
  pillBarBeaconState,
  type PhilVoiceBeaconState,
} from './philVoiceBeaconState';

describe('pillBarBeaconState', () => {
  it('listens while capturing, even when work waits on the person', () => {
    expect(pillBarBeaconState({ isArmed: true, attention: false })).toBe('listening');
    expect(pillBarBeaconState({ isArmed: true, attention: true })).toBe('listening');
  });

  it('shows attention when not capturing and something waits on the person', () => {
    expect(pillBarBeaconState({ isArmed: false, attention: true })).toBe('attention');
  });

  it('rests at idle otherwise', () => {
    expect(pillBarBeaconState({ isArmed: false, attention: false })).toBe('idle');
  });
});

describe('isBeaconLive', () => {
  it('is gold only while Phil is live', () => {
    const live: PhilVoiceBeaconState[] = ['listening', 'speaking', 'driving'];
    const silver: PhilVoiceBeaconState[] = [
      'idle',
      'locked',
      'connecting',
      'paused',
      'attention',
      'error',
    ];
    for (const state of live) expect(isBeaconLive(state)).toBe(true);
    for (const state of silver) expect(isBeaconLive(state)).toBe(false);
  });
});
