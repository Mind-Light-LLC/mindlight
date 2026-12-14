import { describe, expect, it } from 'vitest';
import {
  activityFeedModel,
  buildSharedAdminGovernanceRows,
  connectionsChecklistModel,
  guardrailsChecklistModel,
  workingChipLabel,
  yourChatsActionsModel,
} from './philActionCardFaces';
import { buildDoors } from './philPageModel';
import { normalizePhilConversations, type PhilPageData } from './usePhilPageData';

const NOW = new Date('2026-12-11T14:00:00Z');

function makePhilData(over: Partial<PhilPageData> = {}): PhilPageData {
  return {
    ledger: { kind: 'ready', waiting: 0, working: 0 },
    waiting: [],
    working: [],
    retryLedger: () => undefined,
    jobControl: {
      canCancel: true,
      cancellingJobId: null,
      error: null,
      cancel: () => Promise.resolve(),
    },
    guardrails: {
      loading: false,
      error: false,
      canEdit: true,
      saving: false,
      saveError: null,
      state: {
        paused: false,
        pauseReason: null,
        pausedBy: null,
        pausedAt: null,
        autoEnabled: false,
        autoMaxAmountCents: 0,
        allowExternalSendAuto: false,
        updatedAt: '2026-12-11T13:30:00Z',
      },
      retry: () => undefined,
      save: () => Promise.resolve(true),
    },
    log: {
      readable: true,
      rows: [],
      loading: false,
      error: false,
      hasMore: false,
      loadingMore: false,
      loadMore: () => undefined,
      retry: () => undefined,
    },
    conversations: {
      rows: [],
      loading: false,
      error: false,
      retry: () => undefined,
    },
    doors: buildDoors({ textOnPlan: true, agentAccess: true, agentKeys: 2 }),
    channelUsage: { kind: 'unavailable' },
    reach: [],
    openTab: () => undefined,
    nonprofitId: 'np-1',
    userId: 'u-1',
    isAdminViewer: true,
    team: [],
    textOnPlan: true,
    ...over,
  };
}

describe('philActionCardFaces', () => {
  it('builds Connections checklist from active and inactive doors', () => {
    const model = connectionsChecklistModel(
      buildDoors({ textOnPlan: false, agentAccess: true, agentKeys: 1 }),
    );
    expect(model.done).toBe(3);
    expect(model.total).toBe(4);
    expect(model.items.find((i) => i.id === 'agents')?.title).toBe('Outside agents (MCP)');
    expect(model.items.find((i) => i.id === 'text')?.state).toBe('todo');
  });

  it('builds Guardrails checklist for unloaded, paused, and active states', () => {
    expect(guardrailsChecklistModel(null).done).toBe(0);
    const paused = guardrailsChecklistModel({
      paused: true,
      pauseReason: 'Audit freeze',
      pausedBy: 'u-1',
      pausedAt: NOW.toISOString(),
      autoEnabled: false,
      autoMaxAmountCents: 0,
      allowExternalSendAuto: false,
      updatedAt: NOW.toISOString(),
    });
    expect(paused.done).toBe(0);
    expect(paused.items[0]?.state).toBe('blocked');
    expect(paused.items[0]?.detail).toBe('Audit freeze');

    const activeAuto = guardrailsChecklistModel({
      paused: false,
      pauseReason: null,
      pausedBy: null,
      pausedAt: null,
      autoEnabled: true,
      autoMaxAmountCents: 50_000,
      allowExternalSendAuto: true,
      updatedAt: NOW.toISOString(),
    });
    expect(activeAuto.done).toBe(3);
    expect(activeAuto.items[0]?.title).toContain('$500');
  });

  it('shows full org turns + waiting + shared admin governance to admins, and scopes non-admins to own activity + shared admin updates only', () => {
    const base = makePhilData({
      waiting: [
        {
          id: 'w-1',
          source: 'work_item',
          sourceRowId: 'w-1',
          title: 'Send donor receipts',
          workspaceTabId: 'donors',
          createdAt: '2026-12-11T13:50:00Z',
          updatedAt: '2026-12-11T13:50:00Z',
          proposer: null,
        },
      ],
      log: {
        ...makePhilData().log,
        rows: [
          {
            id: 't-other',
            createdAt: '2026-12-11T13:45:00Z',
            who: 'Rosa Tran',
            door: 'Workspace',
            asked: 'Draft Alameda grant report',
            question: 'Draft Alameda grant report',
            reply: 'Drafted.',
            result: { kind: 'completed', label: 'Answered', tone: 'done', reason: null },
            sessionKey: 'u-2|web',
            latencyMs: null,
            citationCount: null,
          },
        ],
      },
      conversations: {
        rows: [
          {
            id: 'c-mine',
            title: 'Check pantry budget',
            preview: 'Remaining budget is $42,000.',
            updatedAt: '2026-12-11T13:40:00Z',
            channel: 'Workspace',
          },
        ],
        loading: false,
        error: false,
        retry: () => undefined,
      },
    });

    const shared = buildSharedAdminGovernanceRows(base, NOW);
    expect(shared.length).toBeGreaterThanOrEqual(2);

    const adminFeed = activityFeedModel({ ...base, isAdminViewer: true }, NOW);
    expect(adminFeed.entries.some((e) => e.title.includes('Rosa Tran'))).toBe(true);
    expect(adminFeed.entries.some((e) => e.title.includes('Approval waiting'))).toBe(true);
    expect(adminFeed.entries.some((e) => e.title.includes('Admin connection'))).toBe(true);

    const memberFeed = activityFeedModel({ ...base, isAdminViewer: false }, NOW);
    expect(memberFeed.entries.some((e) => e.title.includes('Rosa Tran'))).toBe(false);
    expect(memberFeed.entries.some((e) => e.title.includes('You: Check pantry budget'))).toBe(true);
    expect(memberFeed.entries.some((e) => e.title.includes('Admin connection'))).toBe(true);
  });

  it('pins ongoing operations with live Operating indicators above chat previews in Your chats', () => {
    expect(
      workingChipLabel({
        id: 'j1',
        title: 'Index PDF',
        progress: { done: 2, total: 5, message: 'Reading' },
        note: 'Reading',
        since: null,
        queued: false,
      }),
    ).toBe('Operating · 2 of 5');

    const chats = yourChatsActionsModel(
      makePhilData({
        working: [
          {
            id: 'job:j1',
            title: 'Index 318p NOFO PDF',
            progress: { done: 3, total: 5, message: 'Page 194 of 318' },
            note: 'Page 194 of 318',
            since: '2026-12-11T13:55:00Z',
            queued: false,
          },
        ],
        conversations: {
          rows: [
            {
              id: 'c-1',
              title: 'Cold-chain fund check',
              preview: '$38,450 unspent.',
              updatedAt: '2026-12-11T12:00:00Z',
              channel: 'Workspace',
            },
          ],
          loading: false,
          error: false,
          retry: () => undefined,
        },
      }),
      NOW,
    );

    expect(chats.total).toBe(1);
    expect(chats.unit).toBe('chat operating now · 1 recent');
    expect(chats.items[0]?.status?.label).toBe('Operating · 3 of 5');
    expect(chats.items[0]?.status?.tone).toBe('warn');
    expect(chats.items[1]?.title).toBe('Cold-chain fund check');
  });

  it('normalizes phil_conversations rows safely', () => {
    const out = normalizePhilConversations([
      {
        id: 'conv-1',
        title: '',
        updated_at: '2026-12-11T12:00:00Z',
        messages: [
          { role: 'user', content: 'What is our FY25 audited revenue?' },
          { role: 'assistant', content: 'Your FY25 audited revenue is $2,098,861.' },
        ],
      },
      null,
      { id: '' },
    ]);
    expect(out).toEqual([
      {
        id: 'conv-1',
        title: 'What is our FY25 audited revenue?',
        preview: 'Your FY25 audited revenue is $2,098,861.',
        updatedAt: '2026-12-11T12:00:00Z',
        channel: 'Workspace',
        userMessage: 'What is our FY25 audited revenue?',
        philMessage: 'Your FY25 audited revenue is $2,098,861.',
      },
    ]);
  });
});
