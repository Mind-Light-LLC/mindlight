import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCampaignsLogic } from './useCampaignsLogic';

const mockCreateCampaign = vi.fn();
const mockUpdateCampaign = vi.fn();
const mockRefetch = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockToastPermission = vi.fn();

vi.mock('./useCampaigns', () => ({
  default: vi.fn(() => ({
    campaigns: [],
    metrics: {},
    loading: false,
    createCampaign: mockCreateCampaign,
    updateCampaign: mockUpdateCampaign,
    refetch: mockRefetch,
  })),
}));

vi.mock('@api', () => ({
  campaignsApi: {
    delete: vi.fn(),
  },
  impactApi: {
    listCampaignNeeds: vi.fn(),
    createCampaignNeed: vi.fn(),
    updateCampaignNeed: vi.fn(),
    deleteCampaignNeed: vi.fn(),
  },
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: vi.fn(() => ({
    canCreateCampaigns: true,
    canEditCampaigns: true,
    canArchiveCampaigns: true,
    canDeleteCampaigns: true,
  })),
}));

vi.mock('@components/ui/Toast', () => ({
  PERMISSION_MESSAGES: {
    createCampaign: 'create',
    editCampaign: 'edit',
    archiveCampaign: 'archive',
    deleteCampaign: 'delete',
  },
  useToast: vi.fn(() => ({
    success: mockToastSuccess,
    error: mockToastError,
    permission: mockToastPermission,
  })),
}));

vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: vi.fn(() => vi.fn()),
}));

import { impactApi } from '@api';
const mockedImpactApi = impactApi as any;

describe('useCampaignsLogic', () => {
  const nonprofit = { id: 'np-1', name: 'Test Nonprofit' };

  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateCampaign.mockResolvedValue({ data: { id: 'campaign-1' }, success: true });
    mockUpdateCampaign.mockResolvedValue({ data: { id: 'campaign-1' }, success: true });
    mockedImpactApi.listCampaignNeeds.mockResolvedValue({ data: [], error: null });
    mockedImpactApi.createCampaignNeed.mockResolvedValue({ error: null });
    mockedImpactApi.updateCampaignNeed.mockResolvedValue({ error: null });
    mockedImpactApi.deleteCampaignNeed.mockResolvedValue({ error: null });
  });

  it('maps programId to program_id and creates campaign needs for new campaigns', async () => {
    const { result } = renderHook(() => useCampaignsLogic(nonprofit, vi.fn(), 'pro'));

    await act(async () => {
      await result.current.handleSaveCampaign({
        name: 'Spring Drive',
        goal: 5000,
        endDate: '2026-12-31',
        status: 'active',
        campaignType: 'annual-fund',
        impactStatement: 'Fund field supplies',
        targetAudience: 'community',
        donationTiers: [],
        programId: 'program-1',
        lineItems: [
          {
            name: 'Bus passes',
            description: 'Transit support',
            unitCost: '5',
            quantity: '20',
            category: 'other',
            categoryOther: 'Transit assistance',
            priority: 'critical',
          },
        ],
      });
    });

    expect(mockCreateCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        program_id: 'program-1',
      }),
    );
    expect(mockCreateCampaign.mock.calls[0][0].line_items).toBeUndefined();

    expect(mockedImpactApi.createCampaignNeed).toHaveBeenCalledWith(
      expect.objectContaining({
        campaign_id: 'campaign-1',
        nonprofit_id: 'np-1',
        item_name: 'Bus passes',
        item_unit_cost: 5,
        quantity_needed: 20,
        category: 'other',
        category_other: 'Transit assistance',
        priority: 'critical',
        sort_order: 0,
      }),
    );
  });

  it('diffs existing campaign needs across update, create, and delete', async () => {
    mockedImpactApi.listCampaignNeeds.mockResolvedValue({
      data: [
        { id: 'need-1', item_name: 'Backpacks' },
        { id: 'need-2', item_name: 'Venue rental' },
      ],
      error: null,
    });

    const { result } = renderHook(() => useCampaignsLogic(nonprofit, vi.fn(), 'pro'));

    await act(async () => {
      await result.current.handleSaveCampaign({
        id: 'campaign-1',
        name: 'Summer Program',
        goal: 12000,
        endDate: '2026-09-01',
        status: 'active',
        campaignType: 'annual-fund',
        impactStatement: 'Support summer programming',
        lineItems: [
          {
            id: 'need-1',
            name: 'Backpacks',
            description: 'Updated kit',
            unitCost: '25',
            quantity: '10',
            category: 'supplies',
            categoryOther: '',
            priority: 'normal',
          },
          {
            name: 'Transit cards',
            description: 'For students',
            unitCost: '8',
            quantity: '30',
            category: 'other',
            categoryOther: 'Transit assistance',
            priority: 'critical',
          },
        ],
      });
    });

    expect(mockUpdateCampaign).toHaveBeenCalledWith(
      'campaign-1',
      expect.objectContaining({ program_id: null }),
    );

    expect(mockedImpactApi.updateCampaignNeed).toHaveBeenCalledWith(
      'need-1',
      expect.objectContaining({
        item_name: 'Backpacks',
        item_unit_cost: 25,
        quantity_needed: 10,
        category: 'supplies',
        category_other: null,
        priority: 'normal',
        sort_order: 0,
      }),
    );

    expect(mockedImpactApi.createCampaignNeed).toHaveBeenCalledWith(
      expect.objectContaining({
        campaign_id: 'campaign-1',
        nonprofit_id: 'np-1',
        item_name: 'Transit cards',
        category: 'other',
        category_other: 'Transit assistance',
        priority: 'critical',
        sort_order: 1,
      }),
    );

    expect(mockedImpactApi.deleteCampaignNeed).toHaveBeenCalledWith('need-2');
  });
});
