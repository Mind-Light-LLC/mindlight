import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PhilBlock } from '@/types/philEnvelope';
import PhilAnswerDetailsPanel, { type PhilAnswerDetailsProps } from './PhilAnswerDetails';
import { philAnswerOffersDetails } from './philAnswerAnatomy';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';

vi.mock('../../feedback/PhilMessageFeedback', () => ({
  PhilMessageFeedback: () => React.createElement('div', { 'data-testid': 'feedback-row' }),
}));
vi.mock('../PhilAssistantDetailsDisclosure', () => ({
  PhilAssistantDetailsDisclosure: () => null,
}));

const msg = {
  role: 'assistant',
  content: 'Four gifts have no thank-you yet.',
  thinkingLog: [
    {
      toolInvocationId: 't1',
      toolName: 'list_donors',
      label: 'reading your donors',
      status: 'done',
      ok: true,
      toolClass: 'read',
    },
  ],
} as unknown as PhilRenderableMessage;

const props = (over: Partial<PhilAnswerDetailsProps> = {}): PhilAnswerDetailsProps => ({
  msg,
  isStreaming: false,
  stepsFooter: '1 source',
  foldedBlocks: [],
  blockContext: {},
  showLamFlagHint: false,
  nonprofitId: 'np-1',
  conversationId: null,
  ...over,
});

const context = { isStreaming: false, foldedBlockCount: 0, showLamFlagHint: false, canRate: false };

describe('PhilAnswerDetailsPanel', () => {
  it('opens straight to the steps, then folded figures and the rating row', () => {
    const folded = [
      { kind: 'table', columns: ['Fund'], rows: [['General fund']] },
    ] as unknown as PhilBlock[];
    render(<PhilAnswerDetailsPanel {...props({ foldedBlocks: folded })} />);
    expect(screen.getByTestId('phil-thinking-log')).toHaveTextContent('reading your donors');
    expect(screen.getByTestId('phil-steps-fold-footer')).toHaveTextContent('1 source');
    expect(screen.getByTestId('phil-answer-folded-blocks')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-row')).toBeInTheDocument();
  });
});

describe('philAnswerOffersDetails', () => {
  it('omits the Details fold on normal chat turns and only offers it when folded blocks or DEV hint exist', () => {
    expect(philAnswerOffersDetails(msg, context)).toBe(false);
    const bare = { role: 'assistant', content: 'Hi.' } as unknown as PhilRenderableMessage;
    expect(philAnswerOffersDetails(bare, { ...context, canRate: true })).toBe(false);
    expect(philAnswerOffersDetails(bare, { ...context, foldedBlockCount: 1 })).toBe(true);
    expect(philAnswerOffersDetails(bare, { ...context, showLamFlagHint: true })).toBe(true);
  });

  it('offers no empty toggle when there is nothing to fold', () => {
    const bare = { role: 'assistant', content: 'Hi.' } as unknown as PhilRenderableMessage;
    expect(philAnswerOffersDetails(bare, context)).toBe(false);
  });
});
