import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilVoiceBeacon } from './PhilVoiceBeacon';
import type { PhilVoiceBeaconState } from './philVoiceBeaconState';

/**
 * The voice beacon by the Voice Phil states board (2026-11-27): gold with light
 * waves while live, a pulsing ring while Phil speaks, a lighthouse beam while
 * Phil drives, and silver with a badge whenever it is the person's move.
 */

function beacon(state: PhilVoiceBeaconState) {
  render(<PhilVoiceBeacon state={state} />);
  return screen.getByTestId('phil-voice-beacon');
}

describe('PhilVoiceBeacon', () => {
  it('is decorative, so the button around it carries the name', () => {
    const node = beacon('idle');
    expect(node).toHaveAttribute('aria-hidden', 'true');
    expect(node).toHaveAttribute('data-state', 'idle');
  });

  it('rests as a still silver globe with no waves or badge', () => {
    const node = beacon('idle');
    expect(node).toHaveAttribute('data-live', 'false');
    expect(screen.queryAllByTestId('phil-voice-wave')).toHaveLength(0);
    expect(screen.queryByTestId('phil-voice-badge')).not.toBeInTheDocument();
  });

  it('turns gold and sends out three light waves while listening', () => {
    const node = beacon('listening');
    expect(node).toHaveAttribute('data-live', 'true');
    expect(screen.getAllByTestId('phil-voice-wave')).toHaveLength(3);
    expect(screen.queryByTestId('phil-voice-ring')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-voice-beam')).not.toBeInTheDocument();
  });

  it('adds the voice ring while Phil speaks, without the beam', () => {
    beacon('speaking');
    expect(screen.getByTestId('phil-voice-ring')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-voice-beam')).not.toBeInTheDocument();
  });

  it('sweeps the lighthouse beam only while Phil drives the app', () => {
    beacon('driving');
    expect(screen.getByTestId('phil-voice-beam')).toBeInTheDocument();
    expect(screen.getByTestId('phil-voice-ring')).toBeInTheDocument();
  });

  it.each([
    ['paused', 'info'],
    ['attention', 'attention'],
    ['error', 'danger'],
    ['locked', 'neutral'],
  ] as const)('goes silver with a %s badge', (state, tone) => {
    const node = beacon(state);
    expect(node).toHaveAttribute('data-live', 'false');
    expect(screen.getByTestId('phil-voice-badge')).toHaveAttribute('data-tone', tone);
  });

  it('shows one slow ring while connecting', () => {
    const node = beacon('connecting');
    expect(node).toHaveAttribute('data-live', 'false');
    expect(node.querySelectorAll('[data-slow="true"]')).toHaveLength(1);
  });
});
