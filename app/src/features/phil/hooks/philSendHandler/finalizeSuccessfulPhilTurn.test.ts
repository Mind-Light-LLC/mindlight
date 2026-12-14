import { describe, expect, it, vi, beforeEach } from 'vitest';
import { finalizeSuccessfulPhilTurn } from './finalizeSuccessfulPhilTurn';
import type { PhilMessage } from '../../types';

vi.mock('../../../../api', () => ({
  intelligenceApi: {
    generateTitle: vi.fn().mockResolvedValue({ data: null }),
    captureConversationTurnMemories: vi.fn().mockResolvedValue({}),
  },
}));

describe('finalizeSuccessfulPhilTurn', () => {
  let captured: PhilMessage[] | null;

  beforeEach(() => {
    captured = null;
  });

  it('hydrates canvas-facing tactical artifacts onto the assistant message', async () => {
    const campaignDraft = {
      id: 'c1',
      name: 'Spring Gala',
      summary: 'Annual fundraiser',
      status: 'draft',
      campaignType: 'annual',
      linkedProgramIds: [],
      linkedEventIds: [],
      shellCreated: false,
    };
    const activeEntities = [
      { id: 'e1', kind: 'event' as const, title: 'Gala Night', source: 'thread' as const },
    ];

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Plan a campaign' }],
      userMessage: 'Plan a campaign',
      sentAttachment: null,
      response: {
        assistantRunId: 'run-1',
        envelope: {
          message: { text: 'Here is a draft.' },
          artifacts: {
            campaignDraft,
            activeEntities,
            draftAction: { title: 'Approve launch', id: 'd1' },
          },
        },
        activeEntities,
        campaignDraft,
        reasoningSummary: null,
        sourceCitations: [],
        uiActions: [],
        taskActions: null,
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        const next = typeof updater === 'function' ? updater([]) : updater;
        captured = next;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    expect(captured).not.toBeNull();
    const assistant = captured!.find((m) => m.role === 'assistant');
    expect(assistant).toBeDefined();
    expect(assistant!.campaignDraft).toEqual(campaignDraft);
    expect(assistant!.activeEntities).toEqual(activeEntities);
    expect(assistant!.draftAction).toEqual({ title: 'Approve launch', id: 'd1' });
  });

  it('carries the v3 evidence verdict onto the assistant message', async () => {
    const evidenceVerdict = {
      enforced: true,
      ok: true,
      reason: null,
      factualClaimCount: 2,
      citedClaimCount: 2,
      valueFidelity: {
        enforced: true,
        resolved: true,
        ok: true,
        divergentClaimKeys: ['revenue_total'],
      },
    };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'How much did we raise?' }],
      userMessage: 'How much did we raise?',
      sentAttachment: null,
      response: {
        envelope: { message: { text: 'You raised $412,000.' } },
        evidenceVerdict,
        sourceCitations: [],
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    const assistant = captured!.find((message) => message.role === 'assistant');
    expect(assistant?.evidenceVerdict).toEqual(evidenceVerdict);
  });

  /** A v1 / v2 turn carries no verdict, and must not gain a fabricated one. */
  it('leaves the evidence verdict absent when the response carried none', async () => {
    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Hello' }],
      userMessage: 'Hello',
      sentAttachment: null,
      response: { envelope: { message: { text: 'Hi.' } } },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    const assistant = captured!.find((message) => message.role === 'assistant');
    expect(assistant).toBeDefined();
    expect(assistant).not.toHaveProperty('evidenceVerdict');
  });

  it('wires envelope.sendToUser.beats onto the assistant message as separate beats', async () => {
    const beats = [
      { index: 0, kind: 'conversational', text: 'On it, checking your grants.' },
      { index: 1, kind: 'finding', text: 'Two grants close this month.' },
    ];
    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Any deadlines?' }],
      userMessage: 'Any deadlines?',
      sentAttachment: null,
      response: {
        envelope: { message: { text: beats.map((b) => b.text).join('\n\n') } },
        data: { sendToUser: { beats } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    const assistant = captured!.find((message) => message.role === 'assistant');
    const wired = assistant?.beats as ReadonlyArray<{ text: string }> | undefined;
    expect(wired?.map((b) => b.text)).toEqual([
      'On it, checking your grants.',
      'Two grants close this month.',
    ]);
  });

  it('persists the authoritative v3 terminal status instead of fake completed state', async () => {
    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Draft with missing data' }],
      userMessage: 'Draft with missing data',
      sentAttachment: null,
      response: {
        status: 'abstained',
        envelope: { message: { text: 'I need more information.' } },
        uiJobs: [{ status: 'completed' }],
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    const assistant = captured!.find((message) => message.role === 'assistant');
    expect(assistant?.philStatus).toBe('abstained');
    expect(assistant?.jobStatus).toBe('abstained');
  });

  it('retains the live thinking stream onto the completed assistant message', async () => {
    const liveToolSteps = [
      {
        toolInvocationId: 't1',
        toolName: 'list_open_grants',
        label: 'checking your grants',
        status: 'done' as const,
        ok: true,
        toolClass: 'read' as const,
      },
    ];
    const provisionalRow: PhilMessage = {
      role: 'assistant',
      content: '',
      streamingJobId: 'phil-http-abc',
      liveToolSteps,
    };
    const userRow: PhilMessage = { role: 'user', content: 'How are my grants?' };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [userRow],
      userMessage: 'How are my grants?',
      sentAttachment: null,
      response: {
        assistantRunId: 'run-2',
        envelope: { message: { text: 'You have two open grants.' } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        const next = typeof updater === 'function' ? updater([]) : updater;
        captured = next;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'phil-http-abc',
      messagesSnapshot: [userRow, provisionalRow],
    });

    const assistant = captured!.find((m) => m.role === 'assistant');
    expect(assistant).toBeDefined();
    // The provisional streaming row is dropped, but its live tool steps are
    // carried onto the authoritative message as `thinkingLog`.
    expect(assistant!.streamingJobId).toBeUndefined();
    expect(assistant!.thinkingLog).toEqual(liveToolSteps);
  });

  it('omits thinkingLog when the streaming turn ran no tools', async () => {
    const provisionalRow: PhilMessage = {
      role: 'assistant',
      content: '',
      streamingJobId: 'phil-http-xyz',
      liveToolSteps: [],
    };
    const userRow: PhilMessage = { role: 'user', content: 'Hi' };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [userRow],
      userMessage: 'Hi',
      sentAttachment: null,
      response: { assistantRunId: 'run-3', envelope: { message: { text: 'Hello!' } } },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        const next = typeof updater === 'function' ? updater([]) : updater;
        captured = next;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'phil-http-xyz',
      messagesSnapshot: [userRow, provisionalRow],
    });

    const assistant = captured!.find((m) => m.role === 'assistant');
    expect(assistant!.thinkingLog).toBeUndefined();
  });

  it('keeps the streamed prose when the envelope text is an empty shim on a completed turn', async () => {
    const streamed =
      'You have two open grants: the Ford renewal (due Aug 1) and the Mellon capacity grant.';
    const provisionalRow: PhilMessage = {
      role: 'assistant',
      content: streamed,
      streamingJobId: 'phil-http-floor',
      liveToolSteps: [],
    };
    const userRow: PhilMessage = { role: 'user', content: 'How are my grants?' };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [userRow],
      userMessage: 'How are my grants?',
      sentAttachment: null,
      response: {
        status: 'completed',
        assistantRunId: 'run-floor',
        // Verified envelope text collapsed to empty (the shim case).
        envelope: { message: { text: '' } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'phil-http-floor',
      messagesSnapshot: [userRow, provisionalRow],
    });

    const assistant = captured!.find((m) => m.role === 'assistant');
    expect(assistant!.content).toBe(streamed);
    expect(assistant!.streamedFloorUsed).toBe(true);
    // The pre-floor verified string is retained even though it lost.
    expect(assistant!.verifiedText).toBe('');
  });

  it('keeps the verified text when it is at least as long as the streamed prose', async () => {
    const streamed = 'Two open grants.';
    const verified =
      'You currently have two open grants: the Ford renewal and the Mellon capacity grant.';
    const provisionalRow: PhilMessage = {
      role: 'assistant',
      content: streamed,
      streamingJobId: 'phil-http-verified',
      liveToolSteps: [],
    };
    const userRow: PhilMessage = { role: 'user', content: 'How are my grants?' };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [userRow],
      userMessage: 'How are my grants?',
      sentAttachment: null,
      response: {
        status: 'completed',
        assistantRunId: 'run-verified',
        envelope: { message: { text: verified } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'phil-http-verified',
      messagesSnapshot: [userRow, provisionalRow],
    });

    const assistant = captured!.find((m) => m.role === 'assistant');
    expect(assistant!.content).toBe(verified);
    expect(assistant!.streamedFloorUsed).toBeFalsy();
  });

  it('keeps the shim (not streamed prose) on an abstained turn', async () => {
    const streamed = 'Here is a full detailed answer that the model streamed out.';
    const provisionalRow: PhilMessage = {
      role: 'assistant',
      content: streamed,
      streamingJobId: 'phil-http-abstain',
      liveToolSteps: [],
    };
    const userRow: PhilMessage = { role: 'user', content: 'Draft with missing data' };

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [userRow],
      userMessage: 'Draft with missing data',
      sentAttachment: null,
      response: {
        status: 'abstained',
        assistantRunId: 'run-abstain',
        envelope: { message: { text: '' } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: (updater) => {
        captured = typeof updater === 'function' ? updater([]) : updater;
      },
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
      replaceStreamingJobId: 'phil-http-abstain',
      messagesSnapshot: [userRow, provisionalRow],
    });

    const assistant = captured!.find((m) => m.role === 'assistant');
    // Withholding turn: the streamed prose is NOT surfaced.
    expect(assistant!.content).not.toBe(streamed);
    expect(assistant!.streamedFloorUsed).toBeFalsy();
    expect(assistant!.philStatus).toBe('abstained');
  });

  it('captures memory on every successful turn once a conversation exists', async () => {
    const { intelligenceApi } = await import('../../../../api');
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockClear();

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Our gala moved to May 9.' }],
      userMessage: 'Our gala moved to May 9.',
      sentAttachment: null,
      response: {
        assistantRunId: 'run-3',
        envelope: { message: { text: 'Noted: the gala is now May 9.' } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: 'conv-1',
      modeKey: 'phil',
      setMessages: vi.fn(),
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    // One user message: the old 1-in-3 cadence would have skipped this turn.
    expect(intelligenceApi.captureConversationTurnMemories).toHaveBeenCalledTimes(1);
    expect(intelligenceApi.captureConversationTurnMemories).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'np-1', conversationId: 'conv-1' }),
    );
  });

  it('skips memory capture without an active conversation', async () => {
    const { intelligenceApi } = await import('../../../../api');
    vi.mocked(intelligenceApi.captureConversationTurnMemories).mockClear();

    await finalizeSuccessfulPhilTurn({
      updatedMessages: [{ role: 'user', content: 'Hello there.' }],
      userMessage: 'Hello there.',
      sentAttachment: null,
      response: {
        assistantRunId: 'run-4',
        envelope: { message: { text: 'Hi.' } },
      },
      nonprofit: { id: 'np-1' },
      activeConversationId: null,
      modeKey: 'phil',
      setMessages: vi.fn(),
      setConversations: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      workspacePersist: {},
      philDebugId: null,
    });

    expect(intelligenceApi.captureConversationTurnMemories).not.toHaveBeenCalled();
  });
});
