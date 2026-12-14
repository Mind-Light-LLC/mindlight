import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilChatMessages } from '../PhilChatMessages';

vi.mock('../../feedback/PhilMessageFeedback', () => ({ PhilMessageFeedback: () => null }));
vi.mock('../PhilMessageStructuredActions', () => ({ PhilMessageStructuredActions: () => null }));
vi.mock('../WorkflowRequestCta', () => ({ WorkflowRequestCta: () => null }));
vi.mock('../PhilAssistantDetailsDisclosure', () => ({
  PhilAssistantDetailsDisclosure: () => null,
}));
vi.mock('../PhilAssistantPresentation', () => ({ PhilAssistantPresentation: () => null }));
vi.mock('../PhilCanvasGoToTabLink', () => ({ PhilCanvasGoToTabLink: () => null }));
vi.mock('../PhilUiActionBar', () => ({ PhilUiActionBar: () => null }));
vi.mock('../PhilWorkingStatus', () => ({ PhilWorkingStatus: () => null }));
vi.mock('../TypewriterText', () => ({ default: () => null }));

const baseProps = {
  setMessages: () => {},
  setInput: () => {},
  streamingIdx: -1,
  setStreamingIdx: () => {},
  thinkingState: { isActive: true, currentStep: 'Guessing at your grants' },
  nonprofitId: 'np-1',
};

const THOUGHT = 'Maybe they mean last year, I will quietly assume that';

describe('Phil chat typing bubble, Beat-1 ack bubble, and user reaction', () => {
  it('shows the pure typing indicator in the placeholder row the moment a turn is sent', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'How are our grants doing?' },
          { role: 'assistant', content: '', streamingJobId: 'job-1' },
        ]}
      />,
    );
    const typing = screen.getByTestId('phil-typing-indicator');
    expect(typing).toHaveAttribute('role', 'status');
    expect(typing).toHaveAttribute('aria-label', 'Phil is typing');
    expect(screen.queryByText(/Working on it/i)).toBeNull();
    expect(screen.queryByText(/Guessing at your grants/)).toBeNull();
  });

  it('keeps internal tool labels and raw thinking out of the message while streaming', () => {
    const { container } = render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: '',
            streamingJobId: 'job-2',
            liveToolSteps: [
              {
                toolInvocationId: 'm1',
                toolName: 'model_update',
                label: THOUGHT,
                progressNote: THOUGHT,
                status: 'running',
                toolClass: 'read',
                kind: 'interpretation',
                progressStreaming: true,
              },
              {
                toolInvocationId: 't1',
                toolName: 'list_open_grants',
                label: 'Checking your open grants',
                status: 'running',
                toolClass: 'read',
                reasoning: 'Internal: I am not sure which grants table to use',
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-typing-indicator')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Checking your open grants');
    expect(container.textContent).not.toContain(THOUGHT);
    expect(container.textContent).not.toContain('not sure which grants table');
  });

  it('renders Beat-1 ackText above the live typing indicator while streaming and keeps it above Beat-2 once finished', () => {
    const { rerender } = render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'user',
            content: 'How are our grant deadlines looking?',
            reactionEmoji: '👍',
          },
          {
            role: 'assistant',
            content: '',
            ackText: 'Let me take a look at your grant records.',
            streamingJobId: 'job-3',
          },
        ]}
      />,
    );

    expect(screen.getByTestId('phil-user-reaction')).toHaveTextContent('👍');
    const ackDuringStream = screen.getByTestId('phil-ack-bubble');
    const typingIndicator = screen.getByTestId('phil-typing-indicator');
    expect(ackDuringStream).toHaveTextContent('Let me take a look at your grant records.');
    expect(
      ackDuringStream.compareDocumentPosition(typingIndicator) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    rerender(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'user',
            content: 'How are our grant deadlines looking?',
            reactionEmoji: '👍',
          },
          {
            role: 'assistant',
            ackText: 'Let me take a look at your grant records.',
            content: 'You have two reports due next month.',
            runLatencyMs: 9200,
          },
        ]}
      />,
    );

    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
    expect(screen.queryByTestId('phil-turn-fold')).toBeNull();
    expect(screen.queryByText(/Thought for/)).toBeNull();
    const ackAfterFinish = screen.getByTestId('phil-ack-bubble');
    const replyBubble = screen.getByTestId('phil-reply-bubble');
    expect(ackAfterFinish).toHaveTextContent('Let me take a look at your grant records.');
    expect(replyBubble).toHaveTextContent('You have two reports due next month.');
    expect(
      ackAfterFinish.compareDocumentPosition(replyBubble) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('suppresses ackText when the final answer already starts with ackText', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            ackText: 'Let me check your grants.',
            content: 'Let me check your grants. You have three active awards.',
          },
        ]}
      />,
    );
    expect(screen.queryByTestId('phil-ack-bubble')).toBeNull();
    expect(screen.getByTestId('phil-reply-bubble')).toHaveTextContent(
      'Let me check your grants. You have three active awards.',
    );
  });
});
