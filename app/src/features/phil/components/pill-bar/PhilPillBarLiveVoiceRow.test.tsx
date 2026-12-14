// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  PhilPillBarLiveVoiceRow,
  type PhilPillBarLiveVoiceRowProps,
} from './PhilPillBarLiveVoiceRow';

function renderRow(overrides: Partial<PhilPillBarLiveVoiceRowProps> = {}) {
  const props: PhilPillBarLiveVoiceRowProps = {
    isLive: true,
    isConnecting: false,
    callStage: 'listening',
    isMuted: false,
    liveError: null,
    userTranscript: '',
    assistantTranscript: '',
    onToggleMute: vi.fn(),
    onStopLive: vi.fn(),
    onOpen: vi.fn(),
    ...overrides,
  };
  return { ...render(<PhilPillBarLiveVoiceRow {...props} />), props };
}

describe('PhilPillBarLiveVoiceRow', () => {
  it('renders live status, non-overlapping 48x42 beacon slot, thread opener, mute, and end controls with no persona toggle', () => {
    const { props } = renderRow();

    expect(screen.getByTestId('phil-pill-bar-live-voice')).toBeInTheDocument();
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'listening');
    expect(screen.getByTestId('phil-pill-bar-live-voice-beacon-slot')).toHaveStyle({
      width: '48px',
      height: '42px',
      flex: '0 0 48px',
    });
    expect(screen.getByRole('status')).toHaveTextContent('Phil is listening');
    expect(screen.queryByRole('group', { name: 'Voice persona' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Philipa' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-pill-bar-live-voice-captions')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open your conversation with Phil' }));
    expect(props.onOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Mute microphone' }));
    expect(props.onToggleMute).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'End voice call' }));
    expect(props.onStopLive).toHaveBeenCalledTimes(1);
  });

  it('maps connecting, thinking, speaking, muted, and error stages exclusively to Phil', () => {
    const { rerender } = renderRow({
      isConnecting: true,
      callStage: 'connecting',
      persona: 'philipa',
    });
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'connecting');
    expect(screen.getByRole('status')).toHaveTextContent('Connecting to Phil...');

    rerender(
      <PhilPillBarLiveVoiceRow
        isLive={true}
        isConnecting={false}
        callStage="thinking"
        isMuted={false}
        liveError={null}
        userTranscript="What is our unrestricted balance?"
        assistantTranscript=""
        persona="philipa"
        onToggleMute={vi.fn()}
        onStopLive={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'connecting');
    expect(screen.getByRole('status')).toHaveTextContent('Phil is thinking...');
    expect(screen.getByTestId('phil-pill-bar-live-voice-captions')).toHaveTextContent(
      'You: What is our unrestricted balance?',
    );

    rerender(
      <PhilPillBarLiveVoiceRow
        isLive={true}
        isConnecting={false}
        callStage="speaking"
        isMuted={true}
        liveError={null}
        userTranscript="What is our unrestricted balance?"
        assistantTranscript="Unrestricted cash is $42,000."
        persona="philipa"
        onToggleMute={vi.fn()}
        onStopLive={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'speaking');
    expect(screen.getByRole('status')).toHaveTextContent('Phil is speaking');
    expect(screen.getByRole('button', { name: 'Unmute microphone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('phil-pill-bar-live-voice-captions')).toHaveTextContent(
      'Phil: Unrestricted cash is $42,000.',
    );

    rerender(
      <PhilPillBarLiveVoiceRow
        isLive={true}
        isConnecting={false}
        callStage="muted"
        isMuted={true}
        liveError={null}
        userTranscript=""
        assistantTranscript=""
        onToggleMute={vi.fn()}
        onStopLive={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'paused');
    expect(screen.getByRole('status')).toHaveTextContent('Microphone muted');

    rerender(
      <PhilPillBarLiveVoiceRow
        isLive={false}
        isConnecting={false}
        callStage="error"
        isMuted={false}
        liveError="Voice handshake rejected"
        userTranscript=""
        assistantTranscript=""
        onToggleMute={vi.fn()}
        onStopLive={vi.fn()}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'error');
    expect(screen.getByRole('status')).toHaveTextContent('Voice handshake rejected');
  });
});
