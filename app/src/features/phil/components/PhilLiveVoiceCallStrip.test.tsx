// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilLiveVoiceCallStrip } from './PhilLiveVoiceCallStrip';

describe('PhilLiveVoiceCallStrip', () => {
  it('maps callStage to beacon state and status copy exclusively for Phil with no persona switcher', () => {
    const baseHandlers = {
      onToggleMute: vi.fn(),
      onStopLive: vi.fn(),
    };

    const { rerender } = render(
      <PhilLiveVoiceCallStrip
        callStage="connecting"
        isMuted={false}
        userTranscript=""
        assistantTranscript=""
        {...baseHandlers}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Connecting to Phil...');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'connecting');
    expect(screen.queryByRole('group', { name: 'Voice persona' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Philipa' })).toBeNull();
    expect(screen.queryByTestId('phil-live-voice-captions')).toBeNull();

    rerender(
      <PhilLiveVoiceCallStrip
        callStage="listening"
        persona="philipa"
        isMuted={false}
        userTranscript=""
        assistantTranscript=""
        {...baseHandlers}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Phil is listening');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'listening');

    rerender(
      <PhilLiveVoiceCallStrip
        callStage="thinking"
        persona="philipa"
        isMuted={false}
        userTranscript="What grants close soon?"
        assistantTranscript=""
        {...baseHandlers}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Phil is thinking...');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'connecting');
    expect(screen.getByTestId('phil-live-voice-captions')).toHaveTextContent(
      'You: What grants close soon?',
    );

    rerender(
      <PhilLiveVoiceCallStrip
        callStage="speaking"
        persona="philipa"
        isMuted={false}
        userTranscript="What grants close soon?"
        assistantTranscript="Two applications close next Friday."
        {...baseHandlers}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Phil is speaking');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'speaking');
    expect(screen.getByTestId('phil-live-voice-captions')).toHaveTextContent(
      'Phil: Two applications close next Friday.',
    );

    rerender(
      <PhilLiveVoiceCallStrip
        callStage="muted"
        isMuted={true}
        userTranscript=""
        assistantTranscript=""
        {...baseHandlers}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Microphone muted');
    expect(screen.getByTestId('phil-voice-beacon')).toHaveAttribute('data-state', 'paused');
  });

  it('wires mute toggle and end call controls', () => {
    const onToggleMute = vi.fn();
    const onStopLive = vi.fn();

    const { rerender } = render(
      <PhilLiveVoiceCallStrip
        callStage="listening"
        isMuted={false}
        userTranscript=""
        assistantTranscript=""
        onToggleMute={onToggleMute}
        onStopLive={onStopLive}
      />,
    );

    const muteBtn = screen.getByRole('button', { name: 'Mute microphone' });
    expect(muteBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(muteBtn);
    expect(onToggleMute).toHaveBeenCalledTimes(1);

    rerender(
      <PhilLiveVoiceCallStrip
        callStage="muted"
        isMuted={true}
        userTranscript=""
        assistantTranscript=""
        onToggleMute={onToggleMute}
        onStopLive={onStopLive}
      />,
    );
    const unmuteBtn = screen.getByRole('button', { name: 'Unmute microphone' });
    expect(unmuteBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'End live voice' }));
    expect(onStopLive).toHaveBeenCalledTimes(1);
  });
});
