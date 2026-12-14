import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { volunteerOpportunitiesApi } from './volunteerOpportunities';
import { DASHBOARD_ENTITY_CREATED_EVENT } from './entityCreation';

vi.mock('../client', () => ({
  default: {
    create: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    supabase: {
      auth: {
        getUser: vi.fn(),
      },
    },
  },
}));

import originalApi from '@api/client';

interface MockApiClient {
  create: Mock;
  list: Mock;
  update: Mock;
  supabase: {
    auth: {
      getUser: Mock;
    };
  };
}

const api = originalApi as unknown as MockApiClient;

describe('volunteerOpportunitiesApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-3' } },
      error: null,
    });
  });

  it('creates opportunities with creator attribution and emits a dashboard refresh event', async () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    api.create.mockResolvedValue({
      data: {
        id: 'opp-1',
        nonprofit_id: 'np-3',
        title: 'Saturday Pantry Shift',
      },
      error: null,
    });

    await volunteerOpportunitiesApi.create({
      nonprofit_id: 'np-3',
      title: 'Saturday Pantry Shift',
      status: 'active',
    });

    expect(api.create).toHaveBeenCalledWith(
      'volunteer_opportunities',
      expect.objectContaining({
        nonprofit_id: 'np-3',
        title: 'Saturday Pantry Shift',
        created_by: 'user-3',
      }),
    );

    expect(
      dispatchSpy.mock.calls.some(([event]) => event.type === DASHBOARD_ENTITY_CREATED_EVENT),
    ).toBe(true);

    dispatchSpy.mockRestore();
  });

  it('updates opportunity status via api.update', async () => {
    api.update.mockResolvedValue({
      data: { id: 'opp-1', status: 'active' },
      error: null,
    });

    const res = await volunteerOpportunitiesApi.update('opp-1', { status: 'active' });
    expect(api.update).toHaveBeenCalledWith('volunteer_opportunities', 'opp-1', {
      status: 'active',
    });
    expect(res.error).toBeNull();
  });

  it('counts active volunteer_people bounded to 500 rows and surfaces errors cleanly', async () => {
    api.list.mockResolvedValueOnce({
      data: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }],
      error: null,
    });
    const okRes = await volunteerOpportunitiesApi.countActiveVolunteers('np-3');
    expect(api.list).toHaveBeenCalledWith(
      'volunteer_people',
      { nonprofit_id: 'np-3', status: 'active' },
      { select: 'id', limit: 500 },
    );
    expect(okRes).toEqual({ count: 3, error: null });

    api.list.mockResolvedValueOnce({
      data: [],
      error: new Error('rls blocked'),
    });
    const errRes = await volunteerOpportunitiesApi.countActiveVolunteers('np-3');
    expect(errRes.count).toBe(0);
    expect(errRes.error?.message).toBe('rls blocked');
  });
});
