import { beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignsApi } from './campaigns';
import { DASHBOARD_ENTITY_CREATED_EVENT } from './entityCreation';

vi.mock('../client', () => ({
  default: {
    list: vi.fn(),
    query: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    registerSchema: vi.fn(),
    supabase: {
      auth: {
        getUser: vi.fn(),
      },
    },
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('campaignsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    });
  });

  it('creates campaigns with creator attribution and notifies the map layer', async () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    api.create.mockResolvedValue({
      data: { id: 'campaign-1', nonprofit_id: 'np-1', name: 'Spring Drive' },
      error: null,
    });

    await campaignsApi.create({
      nonprofit_id: 'np-1',
      name: 'Spring Drive',
      goal: 1000,
      program_id: 'program-1',
      status: 'active',
    });

    expect(api.create).toHaveBeenCalledWith(
      'campaigns',
      expect.objectContaining({
        nonprofit_id: 'np-1',
        name: 'Spring Drive',
        program_id: 'program-1',
        created_by: 'user-1',
      }),
    );

    expect(dispatchSpy.mock.calls.map(([event]) => event.type)).toEqual(
      expect.arrayContaining([DASHBOARD_ENTITY_CREATED_EVENT, 'invalidate-nonprofits']),
    );

    dispatchSpy.mockRestore();
  });

  it('lists campaign_entities for a fundraiser', async () => {
    api.list.mockResolvedValue({
      data: [{ id: 'ce-1', campaign_id: 'c-1', entity_type: 'event', entity_id: 'e-1' }],
      error: null,
      count: 1,
    });

    const result = await campaignsApi.listCampaignEntities('c-1');

    expect(api.list).toHaveBeenCalledWith(
      'campaign_entities',
      { campaign_id: 'c-1' },
      { orderBy: 'created_at', ascending: true },
    );
    expect(result.data).toHaveLength(1);
  });

  it('listOrdered requests the joined program relation', async () => {
    api.query.mockResolvedValue({ data: [], error: null });

    await campaignsApi.listOrdered('np-1');

    expect(api.query).toHaveBeenCalledWith('campaigns', expect.any(Function));

    const builder = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };

    api.query.mock.calls[0][1](builder);

    expect(builder.select).toHaveBeenCalledWith(
      expect.stringContaining('program:nonprofit_programs!campaigns_linked_program_id_fkey'),
    );
    expect(builder.eq).toHaveBeenCalledWith('nonprofit_id', 'np-1');
  });
});
