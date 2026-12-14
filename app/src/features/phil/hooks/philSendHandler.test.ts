import { beforeEach, describe, expect, it, vi } from 'vitest';
import { executeSend } from './philSendHandler';
import type { PhilMessage, PhilThinkingState } from '../types';
import type { SetStateAction } from 'react';

const mocks = vi.hoisted(() => ({
  uploadPhilAttachment: vi.fn(),
  removePhilAttachment: vi.fn(),
  uploadWorkspaceFile: vi.fn(),
  runTacticalTurn: vi.fn(),
}));

vi.mock('@lib/philDiagnostics', () => ({
  buildPhilFailureReport: vi.fn(() => ({})),
  createPhilDebugId: vi.fn(() => 'debug-1'),
}));

vi.mock('@lib/monitoring', () => ({
  reportPhilOperationalIssue: vi.fn(),
  trackEvent: vi.fn(),
}));

vi.mock('@lib/financialsPhilContextBridge', () => ({
  mergeFinancialsSubTabIntoSourceContext: vi.fn((sourceContext) => sourceContext),
}));

vi.mock('@api', () => ({
  api: { supabase: { from: vi.fn() } },
  grantsApi: { analyzeNofoEligibility: vi.fn() },
  intelligenceApi: {
    listConversations: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
  storageApi: {
    uploadPhilAttachment: mocks.uploadPhilAttachment,
    removePhilAttachment: mocks.removePhilAttachment,
  },
  uploadWorkspaceFile: mocks.uploadWorkspaceFile,
}));

vi.mock('./philDashboardTacticalTurn', () => ({
  runPhilDashboardTacticalTurn: mocks.runTacticalTurn,
}));

describe('executeSend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runTacticalTurn.mockImplementation(() => new Promise(() => undefined));
  });

  it('mounts the assistant placeholder before persistMessages resolves', async () => {
    let messages: PhilMessage[] = [{ role: 'user', content: 'Who are our top donors?' }];
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });
    const setThinkingState = vi.fn((update: SetStateAction<PhilThinkingState>) => {
      if (typeof update !== 'function') return update;
      return update({
        isActive: false,
        currentStep: '',
        liveActivityLine: null,
        activityLog: [],
      });
    });
    const persistMessages = vi.fn(() => new Promise<{ error: Error | null }>(() => undefined));

    void executeSend({
      userMessage: 'Who are our top donors?',
      sentAttachment: null,
      currentMessages: messages,
      nonprofit: { id: 'np-1', name: 'Test Org' },
      user: { id: 'user-1' },
      assistantRuntime: null,
      setMessages,
      setIsTyping: vi.fn(),
      setThinkingState,
      setAssistantRuntime: vi.fn(),
      persistMessages,
      activeConversationId: 'conv-1',
      setConversations: vi.fn(),
      modeKey: 'phil',
      sourceContext: null,
      messagesRef: { current: messages },
    });

    await Promise.resolve();

    expect(persistMessages).toHaveBeenCalled();
    expect(messages).toEqual([
      { role: 'user', content: 'Who are our top donors?' },
      expect.objectContaining({
        role: 'assistant',
        content: '',
        streamingJobId: 'phil-http-debug-1',
      }),
    ]);
    // The in-flight state opens with nothing invented in it: no canned step
    // labels, no current-step string. The row shows the working dots until a
    // real phase or tool frame arrives.
    expect(setThinkingState).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true, currentStep: '', steps: [] }),
    );
  });

  it('folds relayed phase / eval frames into the provisional row next to the tool steps', async () => {
    let messages: PhilMessage[] = [{ role: 'user', content: 'Draft the LOI' }];
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });
    type StreamHandlers = {
      onProgressFrame?: (frame: {
        type: string;
        correlationId?: string;
        payload: Record<string, unknown>;
      }) => void;
    };
    let handlers: StreamHandlers | null = null;
    mocks.runTacticalTurn.mockImplementation((args: { streamHandlers?: StreamHandlers | null }) => {
      handlers = args.streamHandlers ?? null;
      return new Promise(() => undefined);
    });

    void executeSend({
      userMessage: 'Draft the LOI',
      sentAttachment: null,
      currentMessages: messages,
      nonprofit: { id: 'np-1', name: 'Test Org' },
      user: { id: 'user-1' },
      assistantRuntime: null,
      setMessages,
      setIsTyping: vi.fn(),
      setThinkingState: vi.fn(),
      setAssistantRuntime: vi.fn(),
      persistMessages: vi.fn(() => new Promise<{ error: Error | null }>(() => undefined)),
      activeConversationId: 'conv-1',
      setConversations: vi.fn(),
      modeKey: 'phil',
      sourceContext: null,
      messagesRef: { current: messages },
    });
    await Promise.resolve();
    await Promise.resolve();

    const relay = handlers as StreamHandlers | null;
    expect(relay?.onProgressFrame).toBeTypeOf('function');
    relay?.onProgressFrame?.({
      type: 'phase_v1',
      payload: { seq: 1, phase: 'reading', label: 'Reading your Donors', surface: 'Donors' },
    });
    relay?.onProgressFrame?.({
      type: 'tool_start',
      payload: { toolInvocationId: 't1', toolName: 'list_donors', surface: 'Donors' },
    });
    relay?.onProgressFrame?.({
      type: 'eval_v1',
      payload: {
        seq: 2,
        action: 'loi_draft',
        status: 'ready_for_review',
        summary: 'Ready for your review.',
        reasons: [],
      },
    });
    // A replayed frame (same seq) changes nothing.
    relay?.onProgressFrame?.({
      type: 'phase_v1',
      payload: { seq: 1, phase: 'routing', label: 'stale' },
    });

    const provisional = messages.find((m) => m.streamingJobId === 'phil-http-debug-1');
    expect(provisional?.liveActivity).toMatchObject({
      phase: 'reading',
      label: 'Reading your Donors',
      surface: 'Donors',
      lastSeq: 2,
      gate: { status: 'ready_for_review', action: 'loi_draft' },
    });
    expect(provisional?.liveActivity?.entries).toHaveLength(2);
    expect(provisional?.liveToolSteps).toEqual([
      expect.objectContaining({ toolInvocationId: 't1', status: 'running', surface: 'Donors' }),
    ]);
  });

  it('fails closed instead of answering when an attachment upload fails', async () => {
    let messages: PhilMessage[] = [{ role: 'user', content: 'Summarize this' }];
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });
    mocks.uploadPhilAttachment.mockResolvedValue({
      ok: false,
      message: 'Phil could not securely upload this attachment.',
    });

    await executeSend({
      userMessage: 'Summarize this',
      sentAttachment: new File(['document'], 'report.pdf', { type: 'application/pdf' }),
      currentMessages: messages,
      nonprofit: { id: 'np-1', name: 'Test Org' },
      user: { id: 'user-1' },
      assistantRuntime: null,
      setMessages,
      setIsTyping: vi.fn(),
      setThinkingState: vi.fn(),
      setAssistantRuntime: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      activeConversationId: 'conv-1',
      setConversations: vi.fn(),
      modeKey: 'phil',
      sourceContext: null,
      messagesRef: { current: messages },
    });

    expect(mocks.runTacticalTurn).not.toHaveBeenCalled();
    expect(messages.at(-1)).toEqual(
      expect.objectContaining({
        type: 'system-error',
        content: expect.stringContaining('Attach the file again'),
        jobStatus: 'failed',
      }),
    );
    expect(mocks.removePhilAttachment).not.toHaveBeenCalled();
  });

  // The auto-fired onboarding interview's single access-rejection retry
  // (2026-08-24: the first post-signup turn 403'd while the provisioning tail
  // was still settling, and the new owner's first Phil words were a denial).
  const accessDenied = () =>
    Object.assign(new Error('You do not have access to this nonprofit workspace'), {
      code: 'FORBIDDEN',
    });

  const firstRunSendOptions = (
    messages: PhilMessage[],
    setMessages: (update: SetStateAction<PhilMessage[]>) => void,
    sourceContext: Record<string, unknown> | null,
  ) => ({
    userMessage: 'I just joined Mind Light. Run a 2-minute onboarding interview with me.',
    sentAttachment: null,
    currentMessages: messages,
    nonprofit: { id: 'np-1', name: 'Test Org' },
    user: { id: 'user-1' },
    assistantRuntime: null,
    setMessages,
    setIsTyping: vi.fn(),
    setThinkingState: vi.fn(),
    setAssistantRuntime: vi.fn(),
    persistMessages: vi.fn().mockResolvedValue({ error: null }),
    activeConversationId: 'conv-1',
    setConversations: vi.fn(),
    modeKey: 'phil',
    sourceContext,
  });

  it('retries the first-run interview once after an access rejection, then renders the failure', async () => {
    vi.useFakeTimers();
    try {
      let messages: PhilMessage[] = [];
      const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
        messages = typeof update === 'function' ? update(messages) : update;
      });
      mocks.runTacticalTurn.mockRejectedValue(accessDenied());

      const send = executeSend(
        firstRunSendOptions(messages, setMessages, { jobId: 'new_user_onboarding' }),
      );
      await vi.advanceTimersByTimeAsync(60_000);
      await send;

      expect(mocks.runTacticalTurn).toHaveBeenCalledTimes(3);
      const errors = messages.filter((m) => (m as { type?: string }).type === 'system-error');
      expect(errors).toHaveLength(1);
      expect((errors[0] as { content?: string }).content).toContain('still opening');
      expect((errors[0] as { content?: string }).content).not.toContain('do not have access');
      // Exactly one user line despite the internal retry.
      expect(messages.filter((m) => m.role === 'user')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not retry an access rejection outside the first-run interview', async () => {
    let messages: PhilMessage[] = [];
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });
    mocks.runTacticalTurn.mockRejectedValue(accessDenied());

    await executeSend(firstRunSendOptions(messages, setMessages, null));

    expect(mocks.runTacticalTurn).toHaveBeenCalledTimes(1);
    expect(messages.filter((m) => (m as { type?: string }).type === 'system-error')).toHaveLength(
      1,
    );
  });

  it('does not retry the first-run interview on a non-access failure', async () => {
    let messages: PhilMessage[] = [];
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });
    mocks.runTacticalTurn.mockRejectedValue(new Error('LLM request failed'));

    await executeSend(firstRunSendOptions(messages, setMessages, { jobId: 'new_user_onboarding' }));

    expect(mocks.runTacticalTurn).toHaveBeenCalledTimes(1);
  });

  it('forwards .docx attachment fileName ref to tactical turn and stamps durable workspaceFileId on user row', async () => {
    const docx = new File(['docx'], 'All Peoples Basic Info.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    let messages: PhilMessage[] = [];
    const messagesRef = { current: messages };
    const setMessages = vi.fn((update: SetStateAction<PhilMessage[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
      messagesRef.current = messages;
    });
    mocks.uploadPhilAttachment.mockResolvedValue({
      ok: true,
      ref: {
        kind: 'document',
        mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        storagePath: 'np-1/user-1/doc-1.docx',
        fileName: 'All Peoples Basic Info.docx',
      },
    });
    mocks.uploadWorkspaceFile.mockResolvedValue({ data: { id: 'wf-docx-42' }, error: null });
    mocks.runTacticalTurn.mockResolvedValue({
      data: { text: 'Parsed org details from All Peoples Basic Info.docx.' },
    });

    await executeSend({
      userMessage: 'what can you do with this document and take it in to our details',
      sentAttachment: docx,
      currentMessages: messages,
      nonprofit: { id: 'np-1', name: 'All Peoples Community Center' },
      user: { id: 'user-1' },
      assistantRuntime: null,
      setMessages,
      setIsTyping: vi.fn(),
      setThinkingState: vi.fn(),
      setAssistantRuntime: vi.fn(),
      persistMessages: vi.fn().mockResolvedValue({ error: null }),
      activeConversationId: 'conv-1',
      setConversations: vi.fn(),
      modeKey: 'phil',
      sourceContext: null,
      messagesRef,
    });

    expect(mocks.runTacticalTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [
          {
            kind: 'document',
            mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            storagePath: 'np-1/user-1/doc-1.docx',
            fileName: 'All Peoples Basic Info.docx',
          },
        ],
      }),
    );
    const userRow = messages.find((m) => m.role === 'user') as Record<string, unknown> | undefined;
    expect(userRow?.workspaceFileId).toBe('wf-docx-42');
    expect(mocks.removePhilAttachment).toHaveBeenCalledWith('np-1/user-1/doc-1.docx');
  });
});
