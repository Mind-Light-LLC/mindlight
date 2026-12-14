import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IslandVoiceTranscript } from './IslandVoiceTranscript';

describe('IslandVoiceTranscript', () => {
  it('renders nothing while not listening', () => {
    render(<IslandVoiceTranscript active={false} text="" />);
    expect(screen.queryByTestId('phil-island-voice-transcript')).not.toBeInTheDocument();
  });

  it('renders a polite live region while listening', () => {
    render(<IslandVoiceTranscript active text="" />);
    const region = screen.getByTestId('phil-island-voice-transcript');
    expect(region).toHaveAttribute('role', 'status');
    expect(region).toHaveAttribute('aria-live', 'polite');
  });

  it('shows the F6 placeholder before the first chunk arrives', () => {
    render(<IslandVoiceTranscript active text="" />);
    expect(screen.getByText('Listening. Press F6 again to send.')).toBeInTheDocument();
  });

  it('shows the live capture text as it updates', () => {
    const { rerender } = render(<IslandVoiceTranscript active text="add a program" />);
    expect(screen.getByText('add a program')).toBeInTheDocument();
    rerender(<IslandVoiceTranscript active text="add a program called river" />);
    expect(screen.getByText('add a program called river')).toBeInTheDocument();
  });
});
