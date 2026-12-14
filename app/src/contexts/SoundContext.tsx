/**
 * @module SoundContext
 *
 * UI sound-effect preference (default ON). Persists via {@link soundEngine},
 * which caches the flag in-module so playback stays provider-free. This context
 * only drives the settings toggle and keeps React in sync with that flag.
 *
 * ## Hook: useSound()
 */
import React, { createContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  isSoundEnabled,
  playSound,
  setSoundEnabledPref,
  type SoundType,
} from '@/lib/sound/soundEngine';

export type SoundContextValue = {
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  /** Play a chime for a semantic event (respects the current preference). */
  play: (type: SoundType) => void;
};

const SoundContext = createContext<SoundContextValue | undefined>(undefined);

export const SoundProvider = ({ children }: { children: ReactNode }) => {
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(isSoundEnabled);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledPref(enabled);
    setSoundEnabledState(enabled);
    // Small confirmation chime when turning sound back on.
    if (enabled) playSound('info');
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabledState((prev) => {
      const next = !prev;
      setSoundEnabledPref(next);
      if (next) playSound('info');
      return next;
    });
  }, []);

  const value = useMemo(
    (): SoundContextValue => ({
      soundEnabled,
      setSoundEnabled,
      toggleSound,
      play: playSound,
    }),
    [soundEnabled, setSoundEnabled, toggleSound],
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};
