import { describe, it, expect, vi, beforeEach } from 'vitest';
import impactApi from './impact';

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    query: vi.fn(),
    list: vi.fn(),
    rpc: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('impactApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getImpactScore calls rpc with correct params', async () => {
    await impactApi.getImpactScore('p-1');
    expect(api.rpc).toHaveBeenCalledWith('get_impact_score', { target_profile_id: 'p-1' });
  });

  it('getDonorDonations calls list with correct select and order', async () => {
    await impactApi.getDonorDonations('p-1');
    expect(api.list).toHaveBeenCalledWith(
      'donations',
      { profile_id: 'p-1' },
      expect.objectContaining({
        select: expect.stringContaining('nonprofits'),
        orderBy: 'created_at',
      }),
    );
  });

  it('getDonorPipeline calls list with correct params', async () => {
    await impactApi.getDonorPipeline('p-1');
    expect(api.list).toHaveBeenCalledWith(
      'donation_impact_tracking',
      { donor_profile_id: 'p-1' },
      expect.objectContaining({
        select: expect.stringContaining('campaign_needs'),
        orderBy: 'created_at',
      }),
    );
  });

  it('getTrackingRecord calls get with correct select', async () => {
    await impactApi.getTrackingRecord('t-1');
    expect(api.get).toHaveBeenCalledWith(
      'donation_impact_tracking',
      't-1',
      expect.objectContaining({
        select: expect.stringContaining('campaign_needs'),
      }),
    );
  });

  it('addTrackingUpdate fetches then updates with merged updates', async () => {
    const existing = { id: 't-1', updates: [{ msg: 'old' }] };
    api.get.mockResolvedValue({ data: existing });

    await impactApi.addTrackingUpdate('t-1', { msg: 'new' });

    expect(api.get).toHaveBeenCalledWith('donation_impact_tracking', 't-1');
    expect(api.update).toHaveBeenCalledWith(
      'donation_impact_tracking',
      't-1',
      expect.objectContaining({
        updates: expect.arrayContaining([
          expect.objectContaining({ msg: 'old' }),
          expect.objectContaining({ msg: 'new' }),
        ]),
      }),
    );
  });

  it('listCampaignNeeds calls list with correct order', async () => {
    await impactApi.listCampaignNeeds('c-1');
    expect(api.list).toHaveBeenCalledWith(
      'campaign_needs',
      { campaign_id: 'c-1' },
      expect.objectContaining({ orderBy: 'sort_order' }),
    );
  });

  it('createCampaignNeed preserves dashboard metadata fields', async () => {
    await impactApi.createCampaignNeed({
      campaign_id: 'c-1',
      nonprofit_id: 'np-1',
      item_name: 'Bus passes',
      item_unit_cost: 5,
      quantity_needed: 20,
      category: 'other',
      category_other: 'Transit assistance',
      priority: 'critical',
      sort_order: 2,
    });

    expect(api.insert).toHaveBeenCalledWith(
      'campaign_needs',
      expect.objectContaining({
        category: 'other',
        category_other: 'Transit assistance',
        priority: 'critical',
        sort_order: 2,
      }),
    );
  });

  it('updateCampaignNeed preserves dashboard metadata fields', async () => {
    await impactApi.updateCampaignNeed('need-1', {
      category: 'supplies',
      category_other: null,
      priority: 'optional',
      sort_order: 4,
    });

    expect(api.update).toHaveBeenCalledWith('campaign_needs', 'need-1', {
      category: 'supplies',
      category_other: null,
      priority: 'optional',
      sort_order: 4,
    });
  });

  it('saveNonprofit calls insert with correct data', async () => {
    await impactApi.saveNonprofit('p-1', 'np-1', 'notes');
    expect(api.insert).toHaveBeenCalledWith('saved_nonprofits', {
      profile_id: 'p-1',
      nonprofit_id: 'np-1',
      notes: 'notes',
    });
  });

  it('unsaveNonprofit finds matching record then deletes', async () => {
    api.list.mockResolvedValue({ data: [{ id: 'record-123' }] });
    await impactApi.unsaveNonprofit('p-1', 'np-1');

    expect(api.list).toHaveBeenCalledWith('saved_nonprofits', {
      profile_id: 'p-1',
      nonprofit_id: 'np-1',
    });
    expect(api.delete).toHaveBeenCalledWith('saved_nonprofits', 'record-123');
  });

  it('batchUpdateStatus calls update for each ID', async () => {
    const ids = ['1', '2'];
    const status = 'delivered';
    await impactApi.batchUpdateStatus(ids, status);

    expect(api.update).toHaveBeenCalledTimes(2);
    expect(api.update).toHaveBeenCalledWith('donation_impact_tracking', '1', { status });
    expect(api.update).toHaveBeenCalledWith('donation_impact_tracking', '2', { status });
  });
});
