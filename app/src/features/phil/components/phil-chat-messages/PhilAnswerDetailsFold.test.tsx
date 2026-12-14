import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilBlock } from '@/types/philEnvelope';
import { PhilAnswerDetailsFold, resolveVisibleAckText } from './PhilAnswerDetailsFold';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';

vi.mock('./PhilAnswerDetails', () => ({
  default: () => <div data-testid="mock-details-panel">Loaded details</div>,
}));

describe('PhilAnswerDetailsFold', () => {
  it('starts collapsed and toggles the lazy details panel on click', async () => {
    const msg: PhilRenderableMessage = {
      role: 'assistant',
      content: 'Grounded answer',
    };
    render(
      <PhilAnswerDetailsFold
        msg={msg}
        isStreaming={false}
        stepsFooter="2 sources"
        foldedBlocks={[]}
        blockContext={{}}
        showLamFlagHint={false}
        nonprofitId="np-1"
        conversationId="conv-1"
      />,
    );

    const toggle = screen.getByTestId('phil-answer-details-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('phil-answer-details-panel')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('phil-answer-details-panel')).toBeInTheDocument();
    expect(await screen.findByTestId('mock-details-panel')).toHaveTextContent('Loaded details');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('phil-answer-details-panel')).toBeNull();
  });
});

describe('resolveVisibleAckText', () => {
  it('returns trimmed ackText when distinct from body and inline prose blocks', () => {
    const msg: PhilRenderableMessage = {
      role: 'assistant',
      content: 'Here are the open grants.',
      ackText: '  Let me take a look at your grant records.  ',
    };
    expect(resolveVisibleAckText(msg, [])).toBe('Let me take a look at your grant records.');
  });

  it('suppresses empty ackText and duplicate prefixes in content or first prose block', () => {
    expect(
      resolveVisibleAckText({ role: 'assistant', content: 'Hi', ackText: '   ' }, []),
    ).toBeNull();
    expect(
      resolveVisibleAckText(
        {
          role: 'assistant',
          content: 'Let me check that. Here are the totals.',
          ackText: 'Let me check that.',
        },
        [],
      ),
    ).toBeNull();

    const blocks: PhilBlock[] = [
      { kind: 'prose', markdown: 'Give me a second to review that.\n\nDone.' },
    ];
    expect(
      resolveVisibleAckText(
        {
          role: 'assistant',
          content: '',
          ackText: 'Give me a second to review that.',
        },
        blocks,
      ),
    ).toBeNull();

    expect(
      resolveVisibleAckText(
        {
          role: 'assistant',
          content: '',
          ackText: 'Checking your records.',
          beats: [
            { index: 0, kind: 'conversational', text: 'Checking your records. Almost done.' },
          ],
        },
        [],
      ),
    ).toBeNull();
  });
});
