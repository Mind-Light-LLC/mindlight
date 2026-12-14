import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VoiceMicButton } from './VoiceMicButton';

describe('VoiceMicButton', () => {
  it('renders an accessible button reflecting the listening state', () => {
    const { rerender } = render(<VoiceMicButton isListening={false} onClick={() => {}} />);
    const idle = screen.getByRole('button', { name: /start voice dictation/i });
    expect(idle.getAttribute('aria-pressed')).toBe('false');

    rerender(<VoiceMicButton isListening onClick={() => {}} />);
    const active = screen.getByRole('button', { name: /stop dictation/i });
    expect(active.getAttribute('aria-pressed')).toBe('true');
  });

  it('uses a custom label when provided', () => {
    render(<VoiceMicButton isListening={false} onClick={() => {}} label="Dictate mission" />);
    expect(screen.getByRole('button', { name: 'Dictate mission' })).toBeTruthy();
  });

  it('fires onClick when pressed', () => {
    const onClick = vi.fn();
    render(<VoiceMicButton isListening={false} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not fire onClick when disabled', () => {
    const onClick = vi.fn();
    render(<VoiceMicButton isListening={false} onClick={onClick} disabled />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
});
