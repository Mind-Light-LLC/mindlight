import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilChatMessages } from '../PhilChatMessages';
import type { PhilMessage } from '../../types';

const flag = vi.hoisted(() => ({ replyFooter: false }));
vi.mock('@features/feature-flags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@features/feature-flags')>()),
  useOrgFeatureFlag: (key: string) => (key === 'phil.reply_footer' ? flag.replyFooter : false),
}));
vi.mock('../../feedback/PhilMessageFeedback', () => ({ PhilMessageFeedback: () => null }));
vi.mock('../PhilMessageStructuredActions', () => ({
  PhilMessageStructuredActions: () =>
    React.createElement('div', { 'data-testid': 'structured-actions-host' }),
}));
vi.mock('../WorkflowRequestCta', () => ({ WorkflowRequestCta: () => null }));
vi.mock('../PhilAssistantDetailsDisclosure', () => ({
  PhilAssistantDetailsDisclosure: () => null,
}));
vi.mock('../PhilAssistantPresentation', () => ({ PhilAssistantPresentation: () => null }));
vi.mock('../PhilCanvasGoToTabLink', () => ({ PhilCanvasGoToTabLink: () => null }));
vi.mock('../PhilWorkingStatus', () => ({ PhilWorkingStatus: () => null }));
vi.mock('../TypewriterText', () => ({ default: () => null }));

const baseProps = {
  setMessages: () => {},
  setInput: () => {},
  streamingIdx: -1,
  setStreamingIdx: () => {},
  thinkingState: { isActive: false },
  nonprofitId: 'np-1',
};

const sourceCitations = [
  {
    citationId: 'program:prog-1',
    label: 'Program',
    sourceClass: 'verified_internal',
    raw: { kind: 'program', programId: 'prog-1', sourceClass: 'verified_internal' },
  },
];

function thread(userText: string, extra: Partial<PhilMessage> = {}): PhilMessage[] {
  return [
    { role: 'user', content: userText },
    { role: 'assistant', content: 'Your program served 120 families.', sourceCitations, ...extra },
  ];
}

beforeEach(() => {
  flag.replyFooter = false;
});

describe('PhilAssistantMessageBody reply footer (phil.reply_footer)', () => {
  it('flag off: no footer, and sources stay hidden unless asked (today)', () => {
    render(<PhilChatMessages {...baseProps} messages={thread('How many families?')} />);
    expect(screen.queryByTestId('phil-reply-footer')).toBeNull();
    expect(screen.queryByTestId('phil-inline-citations')).toBeNull();
  });

  it('flag off: an explicit source ask still shows the old source line', () => {
    render(<PhilChatMessages {...baseProps} messages={thread('where did that come from?')} />);
    expect(screen.queryByTestId('phil-reply-footer')).toBeNull();
    expect(screen.getByTestId('phil-inline-citations')).toBeInTheDocument();
  });

  it('flag on: a settled reply that used records shows the footer with Suggest', () => {
    flag.replyFooter = true;
    render(<PhilChatMessages {...baseProps} messages={thread('How many families?')} />);
    const footer = screen.getByTestId('phil-reply-footer');
    expect(footer).toContainElement(screen.getByTestId('phil-inline-citations'));
    expect(screen.getByTestId('phil-reply-permission')).toHaveTextContent('Suggest');
  });

  it('flag on: the footer replaces the source line, so pills render once', () => {
    flag.replyFooter = true;
    render(<PhilChatMessages {...baseProps} messages={thread('where did that come from?')} />);
    expect(screen.getAllByTestId('phil-inline-citations')).toHaveLength(1);
  });

  it('flag on: a plain reply with no sources and nothing staged stays quiet', () => {
    flag.replyFooter = true;
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'thanks' },
          { role: 'assistant', content: 'Any time.' },
        ]}
      />,
    );
    expect(screen.queryByTestId('phil-reply-footer')).toBeNull();
  });

  it('flag on: a streaming reply has no footer yet', () => {
    flag.replyFooter = true;
    render(
      <PhilChatMessages
        {...baseProps}
        messages={thread('How many families?', { streamingJobId: 'job-1' })}
      />,
    );
    expect(screen.queryByTestId('phil-reply-footer')).toBeNull();
  });
});

describe('PhilAssistantMessageBody inline browser slot', () => {
  const sampleBrowserSession = {
    session_id: 'sess-chat-1',
    job_id: 'job-chat-1',
    nonprofit_id: 'mind-light-test-nonprofit',
    portal_domain: 'accounts.submittable.com',
    current_url: 'https://accounts.submittable.com/u/login',
    control_state: 'agent_driving' as const,
    lifecycle: 'active' as const,
    login_scope: 'org_shared' as const,
    live_view_url: 'https://live.example.com/stream/sess-chat-1',
    live_view_expires_at: '2026-12-10T22:00:00Z',
    can_take_control: true,
    can_release_control: false,
    updated_at: '2026-12-10T21:05:00Z',
  };

  const sampleDeliverables = [
    { id: 'save-grants', label: 'Save to Grants', kind: 'save_to_grants' as const },
    { id: 'open-loi', label: 'Open LOI draft', kind: 'open_loi_draft' as const },
  ];

  it('stays dark when inlineBrowserEnabled is false or unset', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'Check our Submittable application' },
          {
            role: 'assistant',
            content: 'Opening the portal now.',
            browserSession: sampleBrowserSession,
            browserDeliverables: sampleDeliverables,
          },
        ]}
      />,
    );
    expect(screen.queryByTestId('phil-inline-browser-card')).toBeNull();
    expect(screen.queryByTestId('phil-browser-deliverable-pills')).toBeNull();
  });

  it('renders the inline browser card and deliverable pills when enabled', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        inlineBrowserEnabled
        messages={[
          { role: 'user', content: 'Check our Submittable application' },
          {
            role: 'assistant',
            content: 'I found the RFP and drafted your LOI.',
            browserSession: sampleBrowserSession,
            browserDeliverables: sampleDeliverables,
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-inline-browser-card')).toBeInTheDocument();
    expect(screen.getByTestId('phil-inline-browser-url')).toHaveTextContent(
      'accounts.submittable.com/u/login',
    );
    expect(screen.getByTestId('phil-deliverable-pill-save-grants')).toHaveTextContent(
      'Save to Grants',
    );
    expect(screen.getByTestId('phil-deliverable-pill-open-loi')).toHaveTextContent(
      'Open LOI draft',
    );
  });
});
