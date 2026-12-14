import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhilPillBar, type PhilPillBarProps } from './PhilPillBar';

/**
 * The voice beacon in the pill bar, dark behind `VITE_PHIL_VOICE_BEACON`. The
 * voice button keeps its contract (label, pressed state, test id); only its
 * face changes from the mic and stop icons to the globe.
 */

function renderBar(overrides: Partial<PhilPillBarProps> = {}) {
  const props: PhilPillBarProps = {
    hidden: false,
    chip: null,
    reaction: null,
    placeholder: 'Ask Phil anything',
    voice: { available: true, isArmed: false, toggle: vi.fn() },
    onOpen: vi.fn(),
    onSend: vi.fn(),
    onOrbReact: vi.fn(),
    ...overrides,
  };
  return { ...render(<PhilPillBar {...props} />), props };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('PhilPillBar voice beacon', () => {
  it('keeps the mic and shows no beacon while the flag is off', () => {
    renderBar();
    const voice = screen.getByRole('button', { name: 'Talk to Phil' });
    expect(voice).not.toHaveAttribute('data-beacon');
    expect(screen.queryByTestId('phil-voice-beacon')).not.toBeInTheDocument();
  });

  it('shows the idle beacon under the same Talk to Phil contract', () => {
    vi.stubEnv('VITE_PHIL_VOICE_BEACON', '1');
    renderBar();
    const voice = screen.getByRole('button', { name: 'Talk to Phil' });
    expect(voice).toHaveAttribute('aria-pressed', 'false');
    expect(voice).toHaveAttribute('data-beacon', 'idle');
    expect(voice).toHaveAttribute('data-testid', 'phil-island-voice');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'idle');
  });

  it('turns gold and reads Stop listening while capturing', () => {
    vi.stubEnv('VITE_PHIL_VOICE_BEACON', '1');
    renderBar({ voice: { available: true, isArmed: true, toggle: vi.fn() } });
    const voice = screen.getByRole('button', { name: 'Stop listening' });
    expect(voice).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'listening');
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'true');
  });

  it('marks attention when something waits on the person', () => {
    vi.stubEnv('VITE_PHIL_VOICE_BEACON', '1');
    renderBar({
      chip: { kind: 'attention', orbState: 'attention', label: '1 needs your OK' },
    });
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'attention');
  });

  it('toggles voice from the beacon', async () => {
    vi.stubEnv('VITE_PHIL_VOICE_BEACON', '1');
    const user = userEvent.setup();
    const { props } = renderBar();
    await user.click(screen.getByRole('button', { name: 'Talk to Phil' }));
    expect(props.voice.toggle).toHaveBeenCalledTimes(1);
  });

  it('is not drawn where voice is not offered', () => {
    vi.stubEnv('VITE_PHIL_VOICE_BEACON', '1');
    renderBar({ voice: { available: false, isArmed: false, toggle: vi.fn() } });
    expect(screen.queryByRole('button', { name: 'Talk to Phil' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-voice-beacon')).not.toBeInTheDocument();
  });
});
