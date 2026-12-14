import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { buildPhilCardModules } from './philActionCards';
import { PhilCardsDataProvider } from './philCardsRuntime';
import { useChatsExpandedModel } from './philChatsExpandedModel';
import type { PhilPageData } from './usePhilPageData';

function makeData(over: Partial<PhilPageData> = {}): PhilPageData {
  return {
    ledger: { kind: 'ready', waiting: 0, working: 1 },
    waiting: [],
    working: [
      {
        id: 'job:j-9',
        title: 'Board packet',
        note: 'Drafting',
        since: '2026-11-16T11:50:00Z',
        queued: false,
        progress: { done: 1, total: 3 },
      },
    ],
    retryLedger: vi.fn(),
    jobControl: {
      canCancel: true,
      cancellingJobId: null,
      error: null,
      cancel: vi.fn().mockResolvedValue(undefined),
    },
    guardrails: {
      loading: false,
      error: false,
      canEdit: true,
      saving: false,
      saveError: null,
      state: null,
      retry: vi.fn(),
      save: vi.fn(),
    },
    log: {
      readable: true,
      rows: [
        {
          id: 't-1',
          createdAt: '2026-11-16T10:00:00Z',
          who: 'Rosa',
          door: 'SMS',
          asked: 'FY25 revenue?',
          question: 'FY25 revenue?',
          reply: '$2M',
          result: { kind: 'answered', label: 'Answered', tone: 'done', reason: null },
          sessionKey: 'u-1|sms',
          latencyMs: null,
          citationCount: 1,
        },
      ],
      loading: false,
      error: false,
      hasMore: false,
      loadingMore: false,
      loadMore: vi.fn(),
      retry: vi.fn(),
    },
    conversations: {
      rows: [
        {
          id: 'c-1',
          title: 'Grant check',
          preview: 'Ready to file',
          updatedAt: '2026-11-16T11:00:00Z',
          channel: 'Workspace',
          userMessage: 'Status?',
          philMessage: 'Ready to file',
          citations: ['Grants ledger'],
        },
      ],
      loading: false,
      error: false,
      retry: vi.fn(),
    },
    doors: [],
    channelUsage: { kind: 'unavailable' },
    reach: [],
    openTab: vi.fn(),
    nonprofitId: 'np-1',
    userId: 'u-1',
    isAdminViewer: true,
    team: [],
    textOnPlan: true,
    ...over,
  };
}

describe('philChatsExpandedModel', () => {
  const chatsCard = buildPhilCardModules(true).find((m) => m.card.key === 'chats')!.card;

  it('filters Web vs SMS vs operating and cancels cancellable jobs via cancellableJobIdOf', async () => {
    const data = makeData();
    const ctx: ExpandedStencilContext = {
      card: chatsCard,
      page: 'home',
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
      onDataMutated: vi.fn(),
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PhilCardsDataProvider data={data} now={new Date('2026-11-16T12:00:00Z')}>
        {children}
      </PhilCardsDataProvider>
    );
    const { result } = renderHook(() => useChatsExpandedModel(ctx), { wrapper });
    expect(result.current.items).toHaveLength(3);

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'cancel-job' });
    });
    expect(data.jobControl.cancel).toHaveBeenCalledWith('j-9');

    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'sms' });
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.detail?.chat?.philMessage).toBe('$2M');
  });
});
