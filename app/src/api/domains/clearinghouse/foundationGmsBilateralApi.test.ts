import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();
let mockUserId: string | null = 'officer-1';

function queue(table: string, data: unknown, error: { message: string } | null = null) {
  const list = tableResponses.get(table) ?? [];
  list.push({ data, error });
  tableResponses.set(table, list);
}

function next(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    eq: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(next(table)),
    single: () => Promise.resolve(next(table)),
    maybeSingle: () => Promise.resolve(next(table)),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: mockUserId ? { id: mockUserId } : null },
            error: null,
          }),
      },
    },
  },
}));

const {
  appendBilateralClarificationMessage,
  createBilateralClarificationThread,
  createFoundationSiteVisit,
  listBilateralClarificationThreads,
  listFoundationSiteVisits,
  updateFoundationSiteVisit,
} = await import('./foundationGmsBilateralApi');

beforeEach(() => {
  tableResponses.clear();
  mockUserId = 'officer-1';
});

describe('foundationGmsBilateralApi', () => {
  it('validates and executes site visit and bilateral clarification thread operations', async () => {
    expect((await listFoundationSiteVisits('')).error?.message).toMatch(/required/);
    queue('foundation_site_visits', [{ id: 'visit-1' }]);
    expect((await listFoundationSiteVisits('fnd-1')).data).toHaveLength(1);

    queue('foundation_site_visits', { id: 'visit-1', status: 'proposed' });
    const createdVisit = await createFoundationSiteVisit({
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      visitTitle: 'Pantry Walkthrough',
      scheduledStartAt: '2026-11-18T18:00:00Z',
    });
    expect(createdVisit.data?.id).toBe('visit-1');

    queue('foundation_site_visits', { id: 'visit-1', status: 'completed' });
    expect((await updateFoundationSiteVisit('visit-1', { status: 'completed' })).data?.status).toBe(
      'completed',
    );

    queue('bilateral_clarification_threads', [{ id: 'thread-1' }]);
    expect((await listBilateralClarificationThreads('fnd-1')).data).toHaveLength(1);

    queue('bilateral_clarification_threads', { id: 'thread-1', status: 'awaiting_nonprofit' });
    const createdThread = await createBilateralClarificationThread({
      counterpartyPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      subject: 'Utility voucher clarification',
      initialMessageBody: 'Please attach invoice.',
    });
    expect(createdThread.data?.id).toBe('thread-1');

    queue('bilateral_clarification_threads', { id: 'thread-1', messages: [] });
    queue('bilateral_clarification_threads', { id: 'thread-1', status: 'resolved' });
    const replied = await appendBilateralClarificationMessage({
      threadId: 'thread-1',
      body: 'Resolved with ledger citation.',
      senderSide: 'foundation',
      nextStatus: 'resolved',
    });
    expect(replied.data?.status).toBe('resolved');
  });
});
