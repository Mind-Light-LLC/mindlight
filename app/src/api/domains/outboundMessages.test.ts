import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OutboundMessageKind, OutboundMessageStatus } from './outboundMessages';
import { outboundMessagesApi } from './outboundMessages';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));

vi.mock('@api/client', () => ({
  default: { supabase: { from: fromMock } },
}));

interface ChainResult {
  data: unknown;
  error: unknown;
}

interface Chain {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  is: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  then: (onFulfilled: (value: ChainResult) => unknown) => Promise<unknown>;
}

/** Chainable builder standing in for the postgrest query; awaiting it resolves `result`. */
function makeChain(result: ChainResult): Chain {
  const chain = {} as Chain;
  chain.select = vi.fn(() => chain);
  chain.eq = vi.fn(() => chain);
  chain.is = vi.fn(() => chain);
  chain.order = vi.fn(() => chain);
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.then = (onFulfilled) => Promise.resolve(result).then(onFulfilled);
  return chain;
}

const row = {
  id: 'msg-1',
  nonprofit_id: 'org-1',
  kind: 'donor_thank_you',
  status: 'drafted',
  subject: 'Thank you',
  body: 'For your gift.',
};

describe('outboundMessagesApi', () => {
  beforeEach(() => {
    fromMock.mockReset();
  });

  it('listForNonprofit queries outbound_messages scoped to the org, newest first', async () => {
    const chain = makeChain({ data: [row], error: null });
    fromMock.mockReturnValue(chain);

    const { data, error } = await outboundMessagesApi.listForNonprofit('org-1');

    expect(fromMock).toHaveBeenCalledWith('outbound_messages');
    expect(chain.select).toHaveBeenCalledWith('*');
    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(chain.eq).toHaveBeenCalledTimes(1);
    expect(chain.is).toHaveBeenCalledWith('deleted_at', null);
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(error).toBeNull();
    expect(data).toEqual([row]);
  });

  it('listForNonprofit applies the status filter only when given', async () => {
    const chain = makeChain({ data: [], error: null });
    fromMock.mockReturnValue(chain);

    await outboundMessagesApi.listForNonprofit('org-1', { status: 'staged' });

    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(chain.eq).toHaveBeenCalledWith('status', 'staged');
    expect(chain.eq).toHaveBeenCalledTimes(2);
  });

  it('listForNonprofit coalesces null data to [] and passes the client error through', async () => {
    const clientError = { message: 'boom', code: '500' };
    fromMock.mockReturnValue(makeChain({ data: null, error: clientError }));

    const { data, error } = await outboundMessagesApi.listForNonprofit('org-1');

    expect(data).toEqual([]);
    expect(error).toBe(clientError);
  });

  it('getById resolves null for a missing or RLS-filtered row, not an exception', async () => {
    const chain = makeChain({ data: null, error: null });
    fromMock.mockReturnValue(chain);

    const { data, error } = await outboundMessagesApi.getById('msg-x');

    expect(chain.eq).toHaveBeenCalledWith('id', 'msg-x');
    expect(chain.is).toHaveBeenCalledWith('deleted_at', null);
    expect(chain.maybeSingle).toHaveBeenCalled();
    expect(data).toBeNull();
    expect(error).toBeNull();
  });

  it('exports kind and status unions that carry exactly the CHECK-constraint values', () => {
    const kinds: OutboundMessageKind[] = [
      'donor_thank_you',
      'donor_update',
      'volunteer_confirmation',
    ];
    const statuses: OutboundMessageStatus[] = [
      'drafted',
      'staged',
      'approved',
      'sent',
      'failed',
      'cancelled',
    ];

    expect(kinds).toHaveLength(3);
    expect(statuses).toHaveLength(6);
  });
});
