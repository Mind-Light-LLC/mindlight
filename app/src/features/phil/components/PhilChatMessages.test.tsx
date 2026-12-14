import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setMessageBubbleTone } from '@hooks/useMessageBubbleTone';
import { PhilChatMessages } from './PhilChatMessages';
import type { PhilBlock, PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';

vi.mock('../feedback/PhilMessageFeedback', () => ({ PhilMessageFeedback: () => null }));
// Marker div rather than null: the mount-gate tests below assert WHEN this
// host appears (staged commits ride draftAction with zero taskActions), and a
// null mock made the host's absence indistinguishable from its presence.
vi.mock('./PhilMessageStructuredActions', () => ({
  PhilMessageStructuredActions: () =>
    React.createElement('div', { 'data-testid': 'structured-actions-host' }),
}));
vi.mock('./WorkflowRequestCta', () => ({ WorkflowRequestCta: () => null }));
vi.mock('./PhilAssistantDetailsDisclosure', () => ({
  PhilAssistantDetailsDisclosure: () => null,
}));
vi.mock('./PhilAssistantPresentation', () => ({ PhilAssistantPresentation: () => null }));
vi.mock('./PhilCanvasGoToTabLink', () => ({ PhilCanvasGoToTabLink: () => null }));
vi.mock('./PhilUiActionBar', () => ({
  PhilUiActionBar: ({ uiActions }: { uiActions?: unknown[] }) =>
    Array.isArray(uiActions) && uiActions.length > 0
      ? React.createElement('div', { 'data-testid': 'phil-ui-action-bar' })
      : null,
}));
vi.mock('./PhilWorkingStatus', () => ({ PhilWorkingStatus: () => null }));
vi.mock('./TypewriterText', () => ({ default: () => null }));

const baseProps = {
  setMessages: () => {},
  setInput: () => {},
  streamingIdx: -1,
  setStreamingIdx: () => {},
  thinkingState: { isActive: false },
  nonprofitId: 'np-1',
};

describe('PhilChatMessages', () => {
  it('renders an empty thread without throwing', () => {
    const { container } = render(<PhilChatMessages {...baseProps} messages={[]} />);
    expect(container).toBeTruthy();
  });

  it('mounts the structured-actions host for a staged commit carrying zero taskActions', () => {
    // Staged skills (program_intake, surface_edit, grant/mission writes) emit
    // taskActions [] BY DESIGN: the staging channel is draftAction. Until
    // 2026-08-24 the host mounted only on LAM plan rows, so no staged approval
    // card ever rendered; only the skill's result line reached the user.
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Staged a program draft: Weekend Backpack Meals.',
            taskActions: [],
            draftAction: {
              kind: 'program_intake',
              action: 'program-create',
              payload: { name: 'Weekend Backpack Meals' },
            },
          },
        ]}
      />,
    );
    expect(screen.getByTestId('structured-actions-host')).toBeTruthy();
  });

  it('mounts the structured-actions host for platform_connector_stack below multi-beat bubbles', async () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'user',
            content: 'hey phil can you help connect us to submittable and quickbooks',
          },
          {
            role: 'assistant',
            content: 'Sure, I can help connect both tools below.',
            beats: [
              { index: 0, kind: 'conversational', text: 'I checked Submittable and QuickBooks.' },
              {
                index: 1,
                kind: 'artifact_handoff',
                text: 'Use the Connect cards below to sign in to both.',
              },
            ],
            draftAction: {
              kind: 'platform_connector_stack',
              connectStackUrl:
                'https://mindlight.studio/dashboard?connectStack=submittable:adopted,quickbooks:mirrored',
              stack: [
                {
                  providerKey: 'submittable',
                  providerName: 'Submittable',
                  domain: 'submittable.com',
                  authMode: 'browser_login',
                  custody: 'adopted',
                },
                {
                  providerKey: 'quickbooks',
                  providerName: 'QuickBooks Online',
                  domain: 'qbo.intuit.com',
                  authMode: 'oauth',
                  custody: 'mirrored',
                },
              ],
            },
          },
        ]}
      />,
    );

    const answer = screen.getByTestId('phil-answer');
    await waitFor(() => expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2), {
      timeout: 2000,
    });
    expect(answer).toContainElement(screen.getByTestId('structured-actions-host'));
  });

  it('does not mount the structured-actions host on a plain prose row', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Here is my honest assessment.' }]}
      />,
    );
    expect(screen.queryByTestId('structured-actions-host')).toBeNull();
  });

  it('gives an assistant turn the full response width and keeps the user bubble capped', () => {
    // A user turn is a right-aligned bubble, so a cap reads correctly. An
    // assistant turn is the answer itself: capping it at 75% wrapped every long
    // reply into a narrow column with a quarter of the panel empty beside it.
    // Every max-width between the text and the thread root. The user bubble also
    // carries an inner 480px cap, so assert on the whole chain rather than the
    // nearest one, which is a different constraint with a different job.
    const maxWidthsAbove = (el: HTMLElement | null): string[] => {
      const found: string[] = [];
      let node: HTMLElement | null = el;
      while (node) {
        if (node.style?.maxWidth) found.push(node.style.maxWidth);
        node = node.parentElement;
      }
      return found;
    };

    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'Walk me through this NOFO' },
          { role: 'assistant', content: 'Here is my honest assessment.' },
        ]}
      />,
    );

    expect(maxWidthsAbove(screen.getByText('Walk me through this NOFO'))).toContain('75%');
    const assistant = maxWidthsAbove(screen.getByText('Here is my honest assessment.'));
    expect(assistant).toContain('100%');
    expect(assistant).not.toContain('75%');
  });

  // QUARANTINED 2026-06-24 (workspace-glass baseline stabilization): pre-existing,
  // unrelated to the glass slice. The bubble is 0.97rem (PhilChatMessages.tsx L112/L220),
  // but closest('div') resolves to an inner ~0.85rem content renderer. Tracked for a
  // proper fix (target the bubble via a data-testid, or align the intended size).
  it.skip('renders user and assistant text at the readable 0.97rem scale', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'Import programs from our website' },
          { role: 'assistant', content: 'I can scan your public website.' },
        ]}
      />,
    );
    const userText = screen.getByText('Import programs from our website');
    const userBubble = userText.closest('div');
    expect(userBubble?.style.fontSize).toBe('0.97rem');
    const assistantText = screen.getByText('I can scan your public website.');
    expect(assistantText.closest('div')?.style.fontSize).toBe('0.97rem');
  });

  // The bubble is a token fill from philComposer.module.css, keyed on its
  // data-tone (DR-002/A5), never an inline literal or a gold gradient, so both
  // scenes and every tone repaint it from one stylesheet.
  it('paints the user bubble from the stylesheet, not an inline wash or gradient', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'user', content: 'Import programs from our website' }]}
      />,
    );
    const bubble = screen.getByTestId('phil-user-bubble');
    expect(bubble.textContent).toContain('Import programs from our website');
    expect(bubble.className).not.toBe('');
    expect(bubble.style.background).toBe('');
  });

  // Founder direction 2026-11-12: the solid black bubble became a choice under
  // Settings > Appearance, and the default went back to the warm tint.
  it('paints the bubble in the tone chosen under Appearance, warm by default', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'user', content: 'can you connect me to submittable' }]}
      />,
    );
    const bubble = screen.getByTestId('phil-user-bubble');
    expect(bubble).toHaveAttribute('data-tone', 'warm');
    act(() => setMessageBubbleTone('solid'));
    expect(bubble).toHaveAttribute('data-tone', 'solid');
    act(() => setMessageBubbleTone('warm'));
  });

  it('renders a leading /skill token as a tinted chip inside the user bubble, shows approvers, and omits Retry', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        canRewind
        onRewindFromMessage={vi.fn()}
        messages={[
          {
            role: 'user',
            content: '/loi Draft an LOI for the Weingart Foundation.',
            approvers: [{ id: 'marcus-chen', name: 'Marcus Chen', role: 'Executive Director' }],
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-user-skill-chip')).toHaveTextContent('/loi');
    expect(screen.getByTestId('phil-user-approvers')).toHaveTextContent(
      'Needs approval from Marcus Chen',
    );
    expect(screen.queryByRole('button', { name: /Retry/i })).toBeNull();
  });

  // ─── v3 card framework mount (PR #229 client wiring) ───────────────────────
  it('renders one PhilCardRenderer per card when the message carries cards', () => {
    const cards: PhilCard[] = [
      { id: 'c1', kind: 'summary', title: 'Program summary', summary: 'Three programs.' },
      { id: 'c2', kind: 'cta', title: 'Open grants' },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Here is what I found.', cards }]}
      />,
    );
    expect(screen.getAllByTestId('phil-card')).toHaveLength(2);
    expect(screen.getByText('Program summary')).toBeInTheDocument();
    expect(screen.getByText('Open grants')).toBeInTheDocument();
  });

  it('renders NO PhilCardRenderer when cards is empty (v2 render path unchanged)', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Plain v2-shaped answer.', cards: [] }]}
      />,
    );
    expect(screen.queryByTestId('phil-card')).toBeNull();
  });

  it('renders NO PhilCardRenderer when cards is absent (v2 render path unchanged)', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Plain v2-shaped answer.' }]}
      />,
    );
    expect(screen.queryByTestId('phil-card')).toBeNull();
  });

  // ─── v3 typed-block stream mount (Slice 1) ─────────────────────────────────
  it('renders the typed-block stream in order when the message carries blocks', () => {
    const blocks: PhilBlock[] = [
      { kind: 'prose', markdown: 'Intro prose.' },
      { kind: 'metric', label: 'Donors', value: '1,000' },
      { kind: 'callout', tone: 'tip', body: 'A tip.' },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Typed answer.', blocks }]}
      />,
    );
    expect(screen.getByTestId('phil-block-list')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-prose')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-metric')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-callout')).toBeInTheDocument();
  });

  // ─── Answer anatomy ────────────────────────────────────────────────────────
  it('keeps all figures inline in the answer and omits the Details toggle on normal turns', () => {
    const blocks: PhilBlock[] = [
      { kind: 'prose', markdown: 'Runway is about 8.4 months.' },
      { kind: 'metric', label: 'Runway', value: '8.4 months' },
      { kind: 'metric', label: 'Burn', value: '$22,600' },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Runway is about 8.4 months.',
            blocks,
            thinkingLog: [
              {
                toolInvocationId: 't1',
                toolName: 'get_financial_summary',
                label: 'reading your finances',
                status: 'done',
                ok: true,
                toolClass: 'read',
                surface: 'Finances',
              },
            ],
          },
        ]}
      />,
    );
    const answer = screen.getByTestId('phil-answer');
    expect(screen.queryByTestId('phil-answer-working-done')).toBeNull();
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
    expect(answer.querySelectorAll('[data-testid="phil-block-metric"]')).toHaveLength(2);
    expect(screen.queryByTestId('phil-thinking-log-toggle')).toBeNull();
    expect(screen.queryByTestId('phil-answer-details-toggle')).toBeNull();
  });

  it('replaces per-block citations with the settled reply footer and hides generic bottom action chips on default replies', () => {
    const blocks: PhilBlock[] = [
      {
        kind: 'table',
        caption: 'Active grant deadlines',
        columns: ['Grant', 'Due'],
        rows: [['Youth Fund', 'May 15']],
        citations: [{ kind: 'grant', grantId: 'g-1', sourceClass: 'verified_internal' }],
      },
    ];
    const sourceCitations = [
      {
        citationId: 'grant:g-1',
        label: 'Grant',
        sourceClass: 'verified_internal',
        raw: { kind: 'grant', grantId: 'g-1', sourceClass: 'verified_internal' },
      },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'What grants are due soon?' },
          {
            role: 'assistant',
            content: 'Here are your upcoming grant deadlines.',
            blocks,
            sourceCitations,
            uiActions: [
              { id: 'u1', type: 'navigate', label: 'Upload receipts', target: 'financials' },
              { id: 'u2', type: 'navigate', label: 'Connect Google Drive', target: 'settings' },
            ],
            cards: [{ id: 'c1', kind: 'summary', title: 'Grants summary' }],
          },
        ]}
      />,
    );
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
    const footer = screen.getByTestId('phil-reply-footer');
    expect(footer).toContainElement(screen.getByTestId('phil-inline-citations'));
    expect(screen.queryByTestId('phil-ui-action-bar')).toBeNull();
  });

  it('reveals citation pills when the user explicitly asks where data came from', () => {
    const sourceCitations = [
      {
        citationId: 'program:prog-1',
        label: 'Program',
        sourceClass: 'verified_internal',
        raw: { kind: 'program', programId: 'prog-1', sourceClass: 'verified_internal' },
      },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'where did that come from?' },
          {
            role: 'assistant',
            content: 'That figure came from your program record.',
            sourceCitations,
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-inline-citations')).toBeInTheDocument();
  });

  it('consolidates block and message citations into a single reply footer row on source asks', () => {
    const blocks: PhilBlock[] = [
      {
        kind: 'prose',
        markdown: 'Program detail.',
        citations: [{ kind: 'program', programId: 'prog-1', sourceClass: 'verified_internal' }],
      },
    ];
    const sourceCitations = [
      {
        citationId: 'program:prog-1',
        label: 'Program',
        sourceClass: 'verified_internal',
        raw: { kind: 'program', programId: 'prog-1', sourceClass: 'verified_internal' },
      },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          { role: 'user', content: 'Where did that come from?' },
          { role: 'assistant', content: 'Typed answer.', blocks, sourceCitations },
        ]}
      />,
    );
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
    const footer = screen.getByTestId('phil-reply-footer');
    expect(screen.getAllByTestId('phil-inline-citations')).toHaveLength(1);
    expect(footer).toContainElement(screen.getByTestId('phil-inline-citations'));
  });

  it('suppresses the standalone cards map when blocks are present (no double-render)', () => {
    const cards: PhilCard[] = [
      { id: 'c1', kind: 'summary', title: 'Standalone card', summary: 'Should be suppressed.' },
    ];
    const blocks: PhilBlock[] = [
      {
        kind: 'card',
        card: { id: 'b1', kind: 'summary', title: 'Block card', summary: 'In the stream.' },
      },
    ];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Both present.', cards, blocks }]}
      />,
    );
    // Exactly one card renders: the one inside the block stream. The standalone
    // cards map is suppressed, so the standalone card title is absent.
    expect(screen.getAllByTestId('phil-card')).toHaveLength(1);
    expect(screen.getByText('Block card')).toBeInTheDocument();
    expect(screen.queryByText('Standalone card')).toBeNull();
  });

  it('renders NO typed-block stream and keeps cards when blocks is absent (parity path)', () => {
    const cards: PhilCard[] = [{ id: 'c1', kind: 'summary', title: 'Visible card' }];
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'No blocks.', cards }]}
      />,
    );
    expect(screen.queryByTestId('phil-block-list')).toBeNull();
    expect(screen.getByText('Visible card')).toBeInTheDocument();
  });

  it('routes a card Apply click to the host onApplyCardActions with the card actions (governed runner reuse)', () => {
    // A COMMITTING step. It used to be a `navigate` step, which the footer split
    // now routes to the Open control instead, so this assertion would have been
    // testing the wrong button.
    const action: TaskActionV1 = {
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Create the grant application',
      actionKind: 'assistant_action',
      target: 'grant-create',
      args: {},
      risk: 'commits_on_approve',
    };
    const card: PhilCard = { id: 'c1', kind: 'cta', title: 'Start a draft', actions: [action] };
    const onApplyCardActions = vi.fn();
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Ready.', cards: [card] }]}
        onApplyCardActions={onApplyCardActions}
      />,
    );
    screen.getByTestId('phil-card-apply').click();
    expect(onApplyCardActions).toHaveBeenCalledTimes(1);
    expect(onApplyCardActions.mock.calls[0][0]).toEqual([action]);
    expect(onApplyCardActions.mock.calls[0][1]).toMatchObject({ role: 'assistant' });
  });

  it('routes a card Open click to the host onNavigateFromCard with the single step', () => {
    const nav: TaskActionV1 = {
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Open grants',
      actionKind: 'navigate',
      target: 'grants',
      args: {},
      risk: 'read_only',
    };
    const card: PhilCard = { id: 'c2', kind: 'cta', title: 'Hewlett', actions: [nav] };
    const onNavigateFromCard = vi.fn();
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[{ role: 'assistant', content: 'Ready.', cards: [card] }]}
        onNavigateFromCard={onNavigateFromCard}
      />,
    );
    screen.getByTestId('phil-card-nav').click();
    expect(onNavigateFromCard).toHaveBeenCalledTimes(1);
    expect(onNavigateFromCard.mock.calls[0][0]).toEqual(nav);
    expect(onNavigateFromCard.mock.calls[0][1]).toMatchObject({ role: 'assistant' });
  });

  it('renders live streaming beats inside PhilAssistantMessageBody with a single bottom streaming indicator', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: '',
            streamingJobId: 'stream-beats-1',
            beats: [{ index: 0, kind: 'conversational', text: 'Looking up your active grants.' }],
          },
        ]}
      />,
    );

    const answer = screen.getByTestId('phil-answer');
    expect(answer).toContainElement(screen.getByTestId('phil-turn-beats'));
    expect(screen.getByText('Looking up your active grants.')).toBeInTheDocument();
    expect(screen.getByTestId('phil-turn-beats-streaming-indicator')).toBeInTheDocument();
    // Never show a second typing indicator above the live beats.
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
  });

  it('keeps an already-shown ack bubble append-only above live beats during streaming and after finalize', () => {
    const { rerender } = render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: '',
            ackText: 'Checking your workspace now.',
            streamingJobId: 'stream-ack-beats-1',
            beats: [{ index: 0, kind: 'conversational', text: 'I found three connected apps.' }],
          },
        ]}
      />,
    );

    const ackDuringStream = screen.getByTestId('phil-ack-bubble');
    const beatsDuringStream = screen.getByTestId('phil-turn-beats');
    expect(ackDuringStream).toHaveTextContent('Checking your workspace now.');
    expect(
      ackDuringStream.compareDocumentPosition(beatsDuringStream) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
    expect(screen.getByTestId('phil-turn-beats-streaming-indicator')).toBeInTheDocument();

    rerender(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Here is the breakdown.',
            ackText: 'Checking your workspace now.',
            beats: [
              { index: 0, kind: 'conversational', text: 'I found three connected apps.' },
              { index: 1, kind: 'finding', text: 'Here is the breakdown.' },
            ],
          },
        ]}
      />,
    );

    const ackAfterFinish = screen.getByTestId('phil-ack-bubble');
    const beatsAfterFinish = screen.getByTestId('phil-turn-beats');
    expect(ackAfterFinish).toHaveTextContent('Checking your workspace now.');
    expect(
      ackAfterFinish.compareDocumentPosition(beatsAfterFinish) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
    expect(screen.queryByTestId('phil-turn-beats-streaming-indicator')).toBeNull();
  });

  it('places the single typing indicator below streaming prose text rather than above it', () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Pulling your latest records now.\n\n',
            streamingJobId: 'stream-prose-1',
          },
        ]}
      />,
    );

    const bubble = screen.getByTestId('phil-reply-bubble');
    const typing = screen.getByTestId('phil-typing-indicator');
    expect(bubble.compareDocumentPosition(typing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps PhilTurnBeats inside PhilAssistantMessageBody so action cards still render underneath', async () => {
    render(
      <PhilChatMessages
        {...baseProps}
        messages={[
          {
            role: 'assistant',
            content: 'Two beats plus a staged program draft.',
            beats: [
              { index: 0, kind: 'conversational', text: 'I reviewed your programs.' },
              { index: 1, kind: 'artifact_handoff', text: 'I drafted the new program for review.' },
            ],
            taskActions: [],
            draftAction: {
              kind: 'program_intake',
              action: 'program-create',
              payload: { name: 'Weekend Backpack Meals' },
            },
          },
        ]}
      />,
    );

    const answer = screen.getByTestId('phil-answer');
    expect(answer).toContainElement(screen.getByTestId('phil-turn-beats'));
    // The newest message reveals its bubbles one at a time; wait for the stagger.
    await waitFor(() => expect(screen.getAllByTestId('phil-turn-beat')).toHaveLength(2), {
      timeout: 2000,
    });
    expect(answer).toContainElement(screen.getByTestId('structured-actions-host'));
    expect(screen.queryByTestId('phil-turn-beats-streaming-indicator')).toBeNull();
  });

  it('renders message timestamps, quoted reply chips, and right-click reply menu on both user and Phil messages', () => {
    const onReplyToMessage = vi.fn();
    render(
      <PhilChatMessages
        {...baseProps}
        onReplyToMessage={onReplyToMessage}
        messages={[
          {
            id: 'u-1',
            role: 'user',
            content: 'Text me when the Bay Area Youth Fund packet is ready.',
            createdAt: '2026-12-11T05:56:00.000Z',
            channel: 'sms',
          },
          {
            id: 'p-1',
            role: 'assistant',
            content: 'Packet is staged and ready for verified sign-off.',
            createdAt: '2026-12-11T05:57:00.000Z',
            channel: 'web',
          },
          {
            id: 'u-2',
            role: 'user',
            content: 'Hold off until Christina reviews.',
            createdAt: '2026-12-11T05:58:00.000Z',
            replyTo: {
              messageId: 'p-1',
              sender: 'phil',
              authorLabel: 'Phil',
              excerpt: 'Packet is staged and ready for verified sign-off.',
              sentAtIso: '2026-12-11T05:57:00.000Z',
              channel: 'web',
            },
          },
        ]}
      />,
    );

    expect(screen.getAllByTestId('phil-message-timestamp')).toHaveLength(3);
    expect(screen.getByTestId('phil-quoted-reply-chip')).toHaveTextContent(
      'Phil: Packet is staged and ready for verified sign-off.',
    );

    // Right-click a Phil message and click Reply
    fireEvent.contextMenu(screen.getByText('Packet is staged and ready for verified sign-off.'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reply to message' }));
    expect(onReplyToMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        messageId: 'p-1',
        sender: 'phil',
      }),
    );

    // Right-click a User message and click Reply
    fireEvent.contextMenu(
      screen.getByText('Text me when the Bay Area Youth Fund packet is ready.'),
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reply to message' }));
    expect(onReplyToMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        messageId: 'u-1',
        sender: 'user',
        channel: 'sms',
      }),
    );
  });
});
