import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isPhilVoiceBeaconEnabled,
  matchesVoiceCommandChord,
  matchesVoicePushToTalkKey,
  PHIL_VOICE_PERSONA_STORAGE_KEY,
  setOrgPhilVoiceBeaconOverride,
} from './philVoice';

afterEach(() => {
  setOrgPhilVoiceBeaconOverride(false);
  vi.unstubAllEnvs();
});

const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

describe('matchesVoicePushToTalkKey', () => {
  it('matches a bare F6', () => {
    expect(matchesVoicePushToTalkKey(key({ key: 'F6' }))).toBe(true);
  });

  it('rejects F6 with any modifier', () => {
    expect(matchesVoicePushToTalkKey(key({ key: 'F6', metaKey: true }))).toBe(false);
    expect(matchesVoicePushToTalkKey(key({ key: 'F6', ctrlKey: true }))).toBe(false);
    expect(matchesVoicePushToTalkKey(key({ key: 'F6', altKey: true }))).toBe(false);
    expect(matchesVoicePushToTalkKey(key({ key: 'F6', shiftKey: true }))).toBe(false);
  });

  it('rejects other keys', () => {
    expect(matchesVoicePushToTalkKey(key({ key: 'F5' }))).toBe(false);
    expect(matchesVoicePushToTalkKey(key({ key: ';' }))).toBe(false);
  });
});

describe('matchesVoiceCommandChord', () => {
  it('still matches the in-sheet Cmd/Ctrl+; chord', () => {
    expect(matchesVoiceCommandChord(key({ key: ';', metaKey: true }))).toBe(true);
    expect(matchesVoiceCommandChord(key({ key: ';', ctrlKey: true }))).toBe(true);
    expect(matchesVoiceCommandChord(key({ key: ';' }))).toBe(false);
  });
});

describe('isPhilVoiceBeaconEnabled & persona storage key', () => {
  it('lights up when org override is enabled even when VITE_PHIL_VOICE_BEACON is unset', () => {
    expect(PHIL_VOICE_PERSONA_STORAGE_KEY).toBe('ml_phil_voice_persona_v1');
    expect(isPhilVoiceBeaconEnabled()).toBe(false);
    setOrgPhilVoiceBeaconOverride(true);
    expect(isPhilVoiceBeaconEnabled()).toBe(true);
    setOrgPhilVoiceBeaconOverride(false);
    expect(isPhilVoiceBeaconEnabled()).toBe(false);
  });
});
