import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
  PhilBlockSegments,
  PhilReplyBubbles,
  answerBubbles,
  segmentBlocks,
} from './PhilReplyBubbles';

describe('PhilReplyBubbles', () => {
  it('renders nothing when the reply has no prose', () => {
    const { container } = render(<PhilReplyBubbles bubbles={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('puts one bubble per beat, in order, without rendering a Phil orb avatar', () => {
    render(
      <PhilReplyBubbles
        bubbles={[
          { key: 'a', content: 'Maya gave $2,500 on Dec 3.', beatKind: 'findings' },
          { key: 'b', content: 'Want me to draft a thank-you?', beatKind: 'proposal' },
        ]}
      />,
    );
    const bubbles = screen.getAllByTestId('phil-reply-bubble');
    expect(bubbles.map((b) => b.textContent)).toEqual([
      'Maya gave $2,500 on Dec 3.',
      'Want me to draft a thank-you?',
    ]);
    expect(bubbles[1]).toHaveAttribute('data-beat-kind', 'proposal');
    expect(screen.queryByTestId('phil-reply-avatar')).toBeNull();
  });

  it('omits any decorative reply orb element from the DOM', () => {
    render(<PhilReplyBubbles bubbles={[{ key: 'a', content: 'Done.' }]} />);
    expect(screen.queryByTestId('phil-reply-avatar')).toBeNull();
  });

  it('cuts typed blocks into prose and card runs without reordering them', () => {
    const blocks = [
      { kind: 'prose', id: 1 },
      { kind: 'prose', id: 2 },
      { kind: 'metric', id: 3 },
      { kind: 'table', id: 4 },
      { kind: 'prose', id: 5 },
    ];
    const segments = segmentBlocks(blocks);
    expect(segments.map((s) => [s.kind, s.start, s.blocks.map((b) => b.id)])).toEqual([
      ['prose', 0, [1, 2]],
      ['cards', 2, [3, 4]],
      ['prose', 4, [5]],
    ]);
  });

  it('puts each prose run in its own bubble group without any orb avatar', () => {
    render(
      <PhilBlockSegments
        blocks={[
          { kind: 'prose', text: 'About 8.4 months.' },
          { kind: 'metric', text: 'Runway' },
          { kind: 'prose', text: 'Restricted gifts are held out.' },
        ]}
        renderBlocks={(blocks, testId) => (
          <div data-testid={testId ?? 'cards'}>{blocks.map((b) => b.text).join(' | ')}</div>
        )}
      />,
    );
    expect(screen.getAllByTestId('phil-reply-bubbles')).toHaveLength(2);
    expect(screen.queryByTestId('phil-reply-avatar')).toBeNull();
    expect(screen.getByTestId('cards')).toHaveTextContent('Runway');
    expect(screen.getAllByTestId('phil-block-bubble').map((b) => b.textContent)).toEqual([
      'About 8.4 months.',
      'Restricted gifts are held out.',
    ]);
  });

  it('splits plain prose into beats, else keeps the whole body in one bubble', () => {
    const beats = [
      { id: 'f', kind: 'findings', markdown: 'Found it.' },
      { id: 'p', kind: 'proposal', markdown: 'Want a draft?' },
    ];
    expect(answerBubbles({ textBody: 'x', beats }).map((b) => b.beatKind)).toEqual([
      'findings',
      'proposal',
    ]);
    expect(answerBubbles({ textBody: 'x', beats: [] })).toEqual([{ key: 'lead', content: 'x' }]);
    expect(answerBubbles({ textBody: null, beats })).toEqual([]);
  });

  it('carries a caller’s test id so the answer beats stay findable', () => {
    render(
      <PhilReplyBubbles
        bubbles={[{ key: 'a', content: 'One.', 'data-testid': 'phil-answer-beat' }]}
      />,
    );
    expect(screen.getByTestId('phil-answer-beat')).toHaveTextContent('One.');
  });

  it('splits multi-beat prose blocks into sequential bubbles while keeping single-beat prose as one bubble', () => {
    const citations = [{ kind: 'grant', id: 'g-1', label: 'Oak Foundation' }];
    render(
      <PhilBlockSegments
        blocks={[
          {
            kind: 'prose',
            markdown: [
              '## Findings',
              'Oak Foundation Q2 report is due May 30.',
              '',
              '### Proposed programs',
              "Here's what I'd propose for next week.",
            ].join('\n'),
            citations,
          },
          { kind: 'metric', markdown: 'Runway' },
          {
            kind: 'prose',
            markdown: 'Restricted gifts are held out.',
          },
        ]}
        renderBlocks={(blocks, testId) => (
          <div
            data-testid={testId ?? 'cards'}
            data-has-citations={String(Boolean((blocks[0] as { citations?: unknown }).citations))}
          >
            {blocks.map((b) => b.markdown).join(' | ')}
          </div>
        )}
      />,
    );

    const groups = screen.getAllByTestId('phil-reply-bubbles');
    expect(groups).toHaveLength(2);

    const bubbles = screen.getAllByTestId('phil-reply-bubble');
    expect(bubbles).toHaveLength(3);
    expect(bubbles[0]).toHaveAttribute('data-beat-kind', 'findings');
    expect(bubbles[1]).toHaveAttribute('data-beat-kind', 'proposal');
    expect(bubbles[2]).not.toHaveAttribute('data-beat-kind');

    const blockContents = screen.getAllByTestId('phil-block-bubble');
    expect(blockContents.map((el) => el.textContent)).toEqual([
      '## Findings\nOak Foundation Q2 report is due May 30.',
      "### Proposed programs\nHere's what I'd propose for next week.",
      'Restricted gifts are held out.',
    ]);
    expect(blockContents[0]).toHaveAttribute('data-has-citations', 'false');
    expect(blockContents[1]).toHaveAttribute('data-has-citations', 'true');
  });

  it('reveals multi-bubble replies sequentially with animated typing dots between bubbles when animateArrival is true', () => {
    vi.useFakeTimers();
    try {
      const onPendingChange = vi.fn();
      render(
        <PhilReplyBubbles
          animateArrival
          staggerMs={520}
          onPendingChange={onPendingChange}
          bubbles={[
            { key: 'b1', content: 'First message from Phil.' },
            { key: 'b2', content: 'Second message with details.' },
            { key: 'b3', content: 'Final message with next step.' },
          ]}
        />,
      );

      expect(screen.getAllByTestId('phil-reply-bubble')).toHaveLength(1);
      expect(screen.getByText('First message from Phil.')).toBeInTheDocument();
      const pending = screen.getByTestId('phil-reply-bubble-pending');
      expect(pending.querySelector('[role="status"][aria-label="Phil is typing"]')).not.toBeNull();
      expect(pending.querySelectorAll('span')).toHaveLength(3);
      expect(onPendingChange).toHaveBeenLastCalledWith(true);

      act(() => {
        vi.advanceTimersByTime(520);
      });
      expect(screen.getAllByTestId('phil-reply-bubble')).toHaveLength(2);
      expect(screen.getByText('Second message with details.')).toBeInTheDocument();
      expect(screen.getByTestId('phil-reply-bubble-pending')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(520);
      });
      expect(screen.getAllByTestId('phil-reply-bubble')).toHaveLength(3);
      expect(screen.getByText('Final message with next step.')).toBeInTheDocument();
      expect(screen.queryByTestId('phil-reply-bubble-pending')).toBeNull();
      expect(onPendingChange).toHaveBeenLastCalledWith(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
