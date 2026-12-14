import { describe, expect, it, vi } from 'vitest';
import type { PhilNdjsonProgressFrame } from '../../../../api/domains/intelligence/philNdjsonFrames';
import type { PhilMessage } from '../../types';
import { finalizeSuccessfulPhilTurn } from './finalizeSuccessfulPhilTurn';
import { buildPhilStreamHandlers } from './streamHandlers';

vi.mock('../../../../api', () => ({
  intelligenceApi: {
    generateTitle: vi.fn().mockResolvedValue({ data: null }),
    captureConversationTurnMemories: vi.fn().mockResolvedValue({}),
  },
}));

function createStore(initial: PhilMessage[]) {
  let rows = initial;
  const ref = { current: initial };
  const setMessages = (updater: PhilMessage[] | ((prev: PhilMessage[]) => PhilMessage[])) => {
    rows = typeof updater === 'function' ? updater(rows) : updater;
    ref.current = rows;
  };
  return {
    getRows: () => rows,
    ref,
    setMessages,
  };
}

describe('buildPhilStreamHandlers', () => {
  it('writes liveStatus onto the matching provisional row and normalizes recovering', () => {
    const store = createStore([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: '', streamingJobId: 'prov-1' },
    ]);
    const handlers = buildPhilStreamHandlers('prov-1', store.setMessages, store.ref);

    handlers.onTurnStatus?.({ reason: 'starting_up', elapsedMs: 5000 });
    expect(store.getRows()[1]?.liveStatus).toBe('starting_up');

    handlers.onTurnStatus?.({ reason: 'recovering', elapsedMs: 12000 });
    expect(store.getRows()[1]?.liveStatus).toBe('still_working');

    handlers.onTurnStatus?.({ reason: 'retrying', elapsedMs: 15000 });
    expect(store.getRows()[1]?.liveStatus).toBe('retrying');
  });

  it('appends model deltas, resets provisional prose, and folds tool/phase frames', () => {
    const store = createStore([{ role: 'assistant', content: '', streamingJobId: 'prov-2' }]);
    const handlers = buildPhilStreamHandlers('prov-2', store.setMessages, store.ref);

    handlers.onProvisionalDelta?.('draft ', false);
    expect(store.getRows()[0]?.content).toBe('draft ');
    expect(store.getRows()[0]?.contentProvisional).toBe(true);

    handlers.onModelDelta?.('Verified ');
    handlers.onModelDelta?.('answer.');
    expect(store.getRows()[0]?.content).toBe('Verified answer.');
    expect(store.getRows()[0]?.contentProvisional).toBe(false);

    handlers.onProgressFrame?.({
      type: 'phase_v1',
      payload: { seq: 1, phase: 'reading', label: 'Checking grant records' },
    });
    expect(store.getRows()[0]?.liveActivity?.label).toBe('Checking grant records');

    handlers.onProgressFrame?.({
      type: 'tool_start',
      payload: { toolInvocationId: 'inv-1', toolName: 'list_open_grants' },
    });
    expect(store.getRows()[0]?.liveToolSteps).toHaveLength(1);
  });

  it('stamps reactionEmoji on the preceding user message and ackText on the assistant row, and preserves both on finalize', async () => {
    const store = createStore([
      { role: 'user', content: 'Check our open grants please' },
      { role: 'assistant', content: '', streamingJobId: 'prov-3' },
    ]);
    const handlers = buildPhilStreamHandlers('prov-3', store.setMessages, store.ref);

    handlers.onProgressFrame?.({
      type: 'reaction',
      payload: { emoji: '✨' },
    } as unknown as PhilNdjsonProgressFrame);
    handlers.onProgressFrame?.({
      type: 'ack',
      payload: { text: 'Let me take a look at your grant records.' },
    } as unknown as PhilNdjsonProgressFrame);

    expect(store.getRows()[0]?.reactionEmoji).toBe('✨');
    expect(store.getRows()[1]?.ackText).toBe('Let me take a look at your grant records.');

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Check our open grants please' }],
      userMessage: 'Check our open grants please',
      sentAttachment: null,
      response: {
        status: 'completed',
        envelope: {
          message: { text: 'You have 3 active grants totaling $150,000.' },
        },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: store.setMessages,
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'prov-3',
      messagesSnapshot: store.ref.current,
    });

    const finalRows = store.getRows();
    expect(finalRows).toHaveLength(2);
    expect(finalRows[0]).toMatchObject({
      role: 'user',
      reactionEmoji: '✨',
    });
    expect(finalRows[1]).toMatchObject({
      role: 'assistant',
      ackText: 'Let me take a look at your grant records.',
      content: 'You have 3 active grants totaling $150,000.',
    });
  });

  it('appends live beat frames sequentially, dedupes by index or text, and skips typewriter on finalize', async () => {
    const store = createStore([
      { role: 'user', content: 'Walk me through our grants and donors' },
      { role: 'assistant', content: '', streamingJobId: 'prov-beats' },
    ]);
    const handlers = buildPhilStreamHandlers('prov-beats', store.setMessages, store.ref);

    handlers.onProgressFrame?.({
      type: 'beat',
      payload: {
        index: 0,
        kind: 'conversational',
        text: 'Let me break that down topic by topic.',
        blocks: [],
        citations: [],
        expects: 'none',
        workItemId: null,
      },
    });
    // Duplicate by index (even with different text) is ignored.
    handlers.onProgressFrame?.({
      type: 'beat',
      payload: { index: 0, kind: 'conversational', text: 'Duplicate index beat' },
    });
    // Duplicate by identical trimmed text is ignored.
    handlers.onProgressFrame?.({
      type: 'beat',
      payload: { index: 1, kind: 'finding', text: '  Let me break that down topic by topic.  ' },
    });
    // Blank beat is ignored.
    handlers.onProgressFrame?.({
      type: 'beat',
      payload: { index: 1, kind: 'finding', text: '   ' },
    });
    // Second distinct beat appends immediately.
    handlers.onProgressFrame?.({
      type: 'beat',
      payload: {
        index: 1,
        kind: 'finding',
        text: 'You have 3 active grants totaling $150,000.',
        blocks: [],
        citations: [],
        expects: 'none',
        workItemId: null,
      },
    });

    const streamingBeats = store.getRows()[1]?.beats;
    expect(streamingBeats).toHaveLength(2);
    expect(streamingBeats?.[0]).toMatchObject({
      index: 0,
      kind: 'conversational',
      text: 'Let me break that down topic by topic.',
    });
    expect(streamingBeats?.[1]).toMatchObject({
      index: 1,
      kind: 'finding',
      text: 'You have 3 active grants totaling $150,000.',
    });

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Walk me through our grants and donors' }],
      userMessage: 'Walk me through our grants and donors',
      sentAttachment: null,
      response: {
        status: 'completed',
        envelope: {
          message: { text: 'You have 3 active grants totaling $150,000.' },
        },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: store.setMessages,
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'prov-beats',
      messagesSnapshot: store.ref.current,
    });

    const finalAssistant = store.getRows()[1];
    expect(finalAssistant?.shouldType).toBe(false);
    expect(finalAssistant?.beats).toHaveLength(2);
  });
});
