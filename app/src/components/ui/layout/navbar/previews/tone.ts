/**
 * Shared palette and the per-preview tone (accent, glow, reduced motion) that
 * every wireKit shape reads, so an Art component never threads them by hand.
 */
import { createContext, useContext } from 'react';

export const EASE = [0.22, 1, 0.36, 1] as const;
export const GOLD = '#D4AF37';
export const OK = '#7fd49a';
export const WARN = '#f5c07a';
export const WIRE = 'rgba(255,255,255,0.16)';
export const WIRE_SOFT = 'rgba(255,255,255,0.09)';
export const INK_3 = 'rgba(255,255,255,0.42)';

export interface Tone {
  accent: string;
  glow: string;
  /** True under prefers-reduced-motion: render final state, no loops. */
  still: boolean;
}

const ToneContext = createContext<Tone>({
  accent: GOLD,
  glow: 'rgba(212,175,55,0.16)',
  still: true,
});

export const ToneProvider = ToneContext.Provider;
export const useTone = (): Tone => useContext(ToneContext);
