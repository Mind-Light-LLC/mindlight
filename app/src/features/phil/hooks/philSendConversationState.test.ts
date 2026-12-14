import type { Dispatch, SetStateAction } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { intelligenceApi } from '../../../api';
import {
  buildFallbackConversationTitle,
  MAX_FIRST_ACTION_TITLE_CHARS,
  persistAssistantTurn,
  persistDetectedActionTurn,
  summarizeFirstConversationAction,
} from './philSendConversationState';
import { conversationTitleLooksLikeRawPrompt } from '../utils/conversationDisplayTitle';
import { NEW_CONVERSATION_PLACEHOLDER_TITLE } from '../constants/conversationTitles';
import type { PhilConversationSummary, PhilMessage } from '../types';

describe('persistDetectedActionTurn', () => {
  it('updates the conversation preview and persists without seeding a verbatim title', () => {
    let conversations: PhilConversationSummary[] = [
      {
        id: 'conv-1',
        title: NEW_CONVERSATION_PLACEHOLDER_TITLE,
        preview: '',
        modeKey: 'phil',
      },
    ];

    const setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>> = (value) => {
      conversations = typeof value === 'function' ? value(conversations) : value;
    };

    const persistMessages = vi.fn();
    const finalMessages: PhilMessage[] = [
      { role: 'user', content: 'launch spring campaign' },
      {
        role: 'assistant',
        content: 'Use the campaign intake below.',
        type: 'action-card',
        actionType: 'workflow-campaign',
      },
    ];

    persistDetectedActionTurn({
      activeConversationId: 'conv-1',
      finalMessages,
      modeKey: 'campaigns',
      persistMessages,
      setConversations,
      userMessage: 'launch spring campaign',
      workspacePersist: {},
    });

    expect(conversations[0]).toMatchObject({
      title: NEW_CONVERSATION_PLACEHOLDER_TITLE,
      preview: 'Use the campaign intake below.',
      previewLastRole: 'assistant',
      modeKey: 'campaigns',
      lastJobStatus: 'awaiting_input',
    });
    expect(persistMessages).toHaveBeenCalledWith(
      finalMessages,
      'conv-1',
      null,
      expect.objectContaining({
        modeKey: 'campaigns',
        lastJobStatus: 'awaiting_input',
      }),
    );
  });
});

describe('persistAssistantTurn titles', () => {
  it('updates preview only and leaves title for the AI auto-title path', async () => {
    let conversations: PhilConversationSummary[] = [
      {
        id: 'conv-2',
        title: NEW_CONVERSATION_PLACEHOLDER_TITLE,
        preview: '',
        modeKey: 'phil',
      },
    ];
    const setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>> = (value) => {
      conversations = typeof value === 'function' ? value(conversations) : value;
    };
    const persistMessages = vi.fn();

    const finalMessages: PhilMessage[] = [
      { role: 'user', content: 'hello there from staff' },
      { role: 'assistant', content: 'Got it.' },
    ];

    persistAssistantTurn({
      activeConversationId: 'conv-2',
      assistantResponse: 'Got it.',
      currentTaskId: null,
      finalMessages,
      jobStatus: 'completed',
      modeKey: 'phil',
      persistMessages,
      setConversations,
      userMessage: 'hello there from staff',
      workspacePersist: {},
    });

    expect(conversations[0]?.title).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
    expect(conversations[0]?.preview).toBe('Got it.');
    expect(conversations[0]?.previewLastRole).toBe('assistant');

    await Promise.resolve();
    expect(conversations[0]?.title).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
    expect('generateTitle' in intelligenceApi).toBe(false);
  });
});

describe('buildFallbackConversationTitle', () => {
  it('maps Phil slash commands to catalog labels', () => {
    expect(
      buildFallbackConversationTitle('\\analyze_grant_eligibility Audit NOFO guidelines'),
    ).toBe('Grant NOFO Eligibility: Audit NOFO guidelines');
  });

  it('truncates long prompts cleanly on a word boundary <= 38 chars so raw-prompt leak filter never rejects them', () => {
    const title = buildFallbackConversationTitle(
      'Can you help me prepare our quarterly board finance packet for the executive committee review next Thursday?',
    );
    expect(title.length).toBeLessThanOrEqual(MAX_FIRST_ACTION_TITLE_CHARS);
    expect(title.endsWith('…')).toBe(false);
    expect(conversationTitleLooksLikeRawPrompt(title)).toBe(false);
  });
});

describe('summarizeFirstConversationAction', () => {
  it('summarizes connector intake handoffs and MealConnect record prompts cleanly', () => {
    expect(
      summarizeFirstConversationAction({
        sourceContext: { connectorIntake: { name: 'MealConnect' } },
      }),
    ).toBe('Connect MealConnect');

    expect(
      summarizeFirstConversationAction({
        userMessage:
          'Help me import or connect our MealConnect records (Food rescue donations, store pickups, and poundage logs).',
      }),
    ).toBe('Connect MealConnect records');
  });

  it('summarizes file attachments and approval routing prompts within 38 chars', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Uploaded a file.',
        attachmentName: 'q3_donations.csv',
      }),
    ).toBe('Import q3_donations.csv');

    expect(
      summarizeFirstConversationAction({
        userMessage: '',
        attachmentName: 'nofo_guidelines.pdf',
      }),
    ).toBe('Review nofo_guidelines.pdf');

    expect(
      summarizeFirstConversationAction({
        userMessage: 'Route outbound message for approval to Maria Lopez.',
        approverNames: ['Maria Lopez'],
      }),
    ).toBe('Approval: Maria Lopez');
  });
});
