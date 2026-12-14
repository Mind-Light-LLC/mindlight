import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { PhilTurnBeats } from './PhilTurnBeats';

describe('PhilTurnBeats', () => {
  it('renders nothing when beats is empty', () => {
    const { container } = render(<PhilTurnBeats beats={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders one discrete phil-turn-beat bubble per beat in order', () => {
    render(
      <PhilTurnBeats
        beats={[
          { index: 0, kind: 'conversational', text: 'Checking your open grants now.' },
          { index: 1, kind: 'finding', text: 'Two applications are due next Friday.' },
          {
            index: 2,
            kind: 'artifact_handoff',
            text: 'I drafted the renewal packet for your review.',
            workItemId: 'wi_123',
          },
        ]}
      />,
    );

    const bubbles = screen.getAllByTestId('phil-turn-beat');
    expect(bubbles).toHaveLength(3);
    expect(bubbles[0]).toHaveTextContent('Checking your open grants now.');
    expect(bubbles[0]).toHaveAttribute('data-beat-kind', 'conversational');
    expect(bubbles[1]).toHaveTextContent('Two applications are due next Friday.');
    expect(bubbles[1]).toHaveAttribute('data-beat-kind', 'finding');
    expect(bubbles[2]).toHaveTextContent('I drafted the renewal packet for your review.');
    expect(bubbles[2]).toHaveAttribute('data-beat-kind', 'artifact_handoff');
  });

  it('attaches children card slot only to the final beat', () => {
    render(
      <PhilTurnBeats
        beats={[
          { index: 0, kind: 'conversational', text: 'First beat.' },
          { index: 1, kind: 'artifact_handoff', text: 'Final beat.' },
        ]}
      >
        <div data-testid="handoff-card">Approval Card</div>
      </PhilTurnBeats>,
    );

    const bubbles = screen.getAllByTestId('phil-turn-beat');
    expect(bubbles[0]).not.toContainElement(screen.getByTestId('handoff-card'));
    expect(bubbles[1]).toContainElement(screen.getByTestId('handoff-card'));
    expect(screen.getAllByTestId('phil-turn-beat-slot')).toHaveLength(1);
  });

  it('reveals complete bubbles one at a time when animateArrival is true', () => {
    vi.useFakeTimers();
    try {
      render(
        <PhilTurnBeats
          animateArrival
          staggerMs={300}
          beats={[
            { index: 0, kind: 'conversational', text: 'Checking Submittable now.' },
            { index: 1, kind: 'artifact_handoff', text: 'Connection card is ready below.' },
          ]}
        />,
      );

      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(1);
      expect(screen.getByTestId('phil-turn-beat-pending')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2);
      expect(screen.queryByTestId('phil-turn-beat-pending')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a subtle streaming indicator below beats while isStreaming is true and hides it when done', () => {
    const { rerender } = render(
      <PhilTurnBeats
        isStreaming
        beats={[{ index: 0, kind: 'conversational', text: 'Checking your grants first.' }]}
      />,
    );

    expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(1);
    expect(screen.getByTestId('phil-turn-beats-streaming-indicator')).toBeInTheDocument();

    rerender(
      <PhilTurnBeats
        isStreaming={false}
        beats={[
          { index: 0, kind: 'conversational', text: 'Checking your grants first.' },
          { index: 1, kind: 'finding', text: 'Two deadlines are coming up next month.' },
        ]}
      />,
    );

    expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2);
    expect(screen.queryByTestId('phil-turn-beats-streaming-indicator')).toBeNull();
  });

  it('never replays the stagger for beats that already streamed live', () => {
    const beats = [
      { index: 0, kind: 'conversational', text: 'Checking your grants first.' },
      { index: 1, kind: 'finding', text: 'Two deadlines are coming up next month.' },
    ];
    const { rerender } = render(<PhilTurnBeats isStreaming animateArrival={false} beats={beats} />);
    rerender(<PhilTurnBeats isStreaming={false} animateArrival beats={beats} />);
    expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2);
    expect(screen.queryByTestId('phil-turn-beat-pending')).toBeNull();
  });

  it('paces newly finalized beats one by one with animated typing dots after 1 beat streamed live', () => {
    vi.useFakeTimers();
    try {
      const onPendingChange = vi.fn();
      const { rerender } = render(
        <PhilTurnBeats
          isStreaming
          animateArrival
          staggerMs={520}
          onPendingChange={onPendingChange}
          beats={[{ index: 0, kind: 'conversational', text: 'Checking MealConnect now.' }]}
        />,
      );

      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(1);
      expect(screen.getByTestId('phil-turn-beats-streaming-indicator')).toBeInTheDocument();

      rerender(
        <PhilTurnBeats
          isStreaming={false}
          animateArrival
          staggerMs={520}
          onPendingChange={onPendingChange}
          beats={[
            { index: 0, kind: 'conversational', text: 'Checking MealConnect now.' },
            { index: 1, kind: 'finding', text: 'MealConnect is not connected yet.' },
            { index: 2, kind: 'artifact_handoff', text: 'Choose portal sign-in or CSV upload.' },
          ]}
        >
          <div data-testid="mealconnect-card">Connect MealConnect</div>
        </PhilTurnBeats>,
      );

      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(1);
      const pendingBubble = screen.getByTestId('phil-turn-beat-pending');
      expect(
        pendingBubble.querySelector('[role="status"][aria-label="Phil is typing"]'),
      ).not.toBeNull();
      expect(pendingBubble.querySelectorAll('span')).toHaveLength(3);
      expect(screen.queryByTestId('mealconnect-card')).toBeNull();
      expect(onPendingChange).toHaveBeenLastCalledWith(true);

      act(() => {
        vi.advanceTimersByTime(520);
      });
      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2);
      expect(screen.getByTestId('phil-turn-beat-pending')).toBeInTheDocument();
      expect(screen.queryByTestId('mealconnect-card')).toBeNull();

      act(() => {
        vi.advanceTimersByTime(520);
      });
      expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(3);
      expect(screen.queryByTestId('phil-turn-beat-pending')).toBeNull();
      expect(screen.getByTestId('mealconnect-card')).toBeInTheDocument();
      expect(onPendingChange).toHaveBeenLastCalledWith(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
