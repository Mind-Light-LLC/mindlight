import { describe, expect, it, vi, beforeEach } from 'vitest';
import { intelligenceApi } from '../../../../api';
import { reportPhilOperationalIssue } from '@lib/monitoring';
import { runPhilTurnConversationFollowUp } from './finalizeSuccessfulPhilTurnFollowUp';

vi.mock('../../../../api', () => ({
  intelligenceApi: {
    captureConversationTurnMemories: vi.fn(),
  },
}));

vi.mock('@lib/monitoring', () => ({ reportPhilOperationalIssue: vi.fn() }));

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function runTurn() {
  return runPhilTurnConversationFollowUp({
    activeConversationId: 'conv-1',
    finalMessages: [
      { role: 'user', content: 'Our gala moved to May 9.' },
      { role: 'assistant', content: 'Noted.' },
    ],
    responseContent: 'Noted.',
    userMessage: 'Our gala moved to May 9.',
    modeKey: 'phil',
    response: {},
    dataTaskState: null,
    uiJobs: [],
    setConversations: vi.fn(),
    persistMessages: vi.fn().mockResolvedValue({ error: null }),
    nonprofit: { id: 'np-1' },
    workspacePersist: {},
    philDebugId: null,
  });
}

describe('runPhilTurnConversationFollowUp memory capture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports a capture that resolves with an error, without message content', async () => {
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockResolvedValue({
      data: null,
      error: new Error('edge refused'),
    } as never);

    await expect(runTurn()).resolves.toBeUndefined();
    await flush();

    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);
    const [title, context] = vi.mocked(reportPhilOperationalIssue).mock.calls[0];
    expect(title).toBe('phil_memory_capture_failed');
    expect(context).toMatchObject({ conversationId: 'conv-1', errorName: 'Error' });
    expect(JSON.stringify(context)).not.toContain('gala');
  });

  it('reports a capture that throws and still finishes the turn', async () => {
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    await expect(runTurn()).resolves.toBeUndefined();
    await flush();

    expect(reportPhilOperationalIssue).toHaveBeenCalledWith(
      'phil_memory_capture_failed',
      expect.objectContaining({ conversationId: 'conv-1', errorName: 'TypeError' }),
    );
  });

  it('reports nothing when capture succeeds', async () => {
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockResolvedValue({
      data: {},
      error: null,
    } as never);

    await runTurn();
    await flush();

    expect(reportPhilOperationalIssue).not.toHaveBeenCalled();
  });

  it('persists a deterministic first-action title and triggers auto-title even when React 18 defers setConversations', async () => {
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockResolvedValue({
      data: {},
      error: null,
    } as never);

    const deferredUpdaters: Array<(prev: unknown[]) => unknown[]> = [];
    const setConversations = vi.fn((update: unknown) => {
      if (typeof update === 'function') {
        // Simulate React 18 async state batching after an await: updater does NOT run synchronously.
        deferredUpdaters.push(update as (prev: unknown[]) => unknown[]);
      }
    });
    const persistMessages = vi.fn().mockResolvedValue({ error: null });
    const onAutoTitleFirstTurn = vi.fn();

    await runPhilTurnConversationFollowUp({
      activeConversationId: 'conv-meal',
      finalMessages: [
        {
          role: 'user',
          content:
            'Help me import or connect our MealConnect records (Food rescue donations, store pickups).',
        },
        { role: 'assistant', content: 'MealConnect is not connected yet.' },
      ],
      responseContent: 'MealConnect is not connected yet.',
      userMessage:
        'Help me import or connect our MealConnect records (Food rescue donations, store pickups).',
      modeKey: 'phil',
      response: {},
      dataTaskState: null,
      uiJobs: [],
      setConversations: setConversations as never,
      persistMessages,
      nonprofit: { id: 'np-1' },
      workspacePersist: {},
      philDebugId: null,
      onAutoTitleFirstTurn,
    });

    expect(onAutoTitleFirstTurn).toHaveBeenCalledWith(
      'conv-meal',
      'Help me import or connect our MealConnect records (Food rescue donations, store pickups).',
      'MealConnect is not connected yet.',
    );
    expect(persistMessages).toHaveBeenCalledWith(
      expect.any(Array),
      'conv-meal',
      'Connect MealConnect records',
      expect.any(Object),
    );

    const nextList = deferredUpdaters[0]?.([
      { id: 'conv-meal', title: 'New conversation', preview: '', modeKey: 'phil' },
    ]) as Array<{ title: string; preview: string }>;
    expect(nextList?.[0]?.title).toBe('Connect MealConnect records');
  });
});
