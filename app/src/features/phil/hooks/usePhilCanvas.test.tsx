import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePhilCanvas } from './usePhilCanvas';

vi.mock('@api', () => ({
  campaignsApi: {
    listOrdered: vi.fn(),
  },
  programsApi: {
    list: vi.fn(),
  },
  eventsApi: {
    list: vi.fn(),
  },
}));

import { campaignsApi, eventsApi, programsApi } from '@api';

describe('usePhilCanvas', () => {
  beforeEach(() => {
    vi.mocked(campaignsApi.listOrdered).mockResolvedValue({
      data: [{ id: 'campaign-1', name: 'Spring Appeal', goal: 25000, status: 'planning' }],
      error: null,
    } as never);
    vi.mocked(programsApi.list).mockResolvedValue({
      data: {
        programs: [
          { id: 'program-1', name: 'Youth Leadership', description: 'Leadership cohorts' },
        ],
      },
      error: null,
    } as never);
    vi.mocked(eventsApi.list).mockResolvedValue({
      data: [{ id: 'event-1', title: 'Spring Gala', event_date: '2026-05-10', status: 'planning' }],
      error: null,
    } as never);
  });

  it('hydrates active campaign context from the latest assistant payload', async () => {
    const { result } = renderHook(() =>
      usePhilCanvas({
        nonprofitId: 'np-1',
        activeConversationId: 'conv-1',
        messages: [
          {
            role: 'assistant',
            content: 'Created the campaign shell.',
            activeEntities: [
              { id: 'campaign-9', kind: 'campaign', title: 'Summer Drive', source: 'thread' },
              { id: 'program-1', kind: 'program', title: 'Youth Leadership', source: 'thread' },
            ],
            campaignDraft: {
              id: 'campaign-9',
              name: 'Summer Drive',
              summary: 'A summer fundraising push.',
              status: 'planning',
              campaignType: 'community_campaign',
              linkedProgramIds: ['program-1'],
              linkedEventIds: [],
              shellCreated: true,
            },
          },
        ],
      }),
    );

    await waitFor(() => {
      expect(result.current.canvasContext.activeCampaignId).toBe('campaign-9');
    });

    expect(result.current.activeSelections.map((entity) => entity.title)).toContain('Summer Drive');
    expect(result.current.canvasState.campaignDraft?.name).toBe('Summer Drive');
  });

  it('lets operators toggle program context from the dock', async () => {
    const { result } = renderHook(() =>
      usePhilCanvas({
        nonprofitId: 'np-1',
        activeConversationId: 'conv-2',
        messages: [
          {
            role: 'assistant',
            content: 'Here are programs tied to this thread.',
            activeEntities: [
              {
                id: 'program-1',
                kind: 'program',
                title: 'Youth Leadership',
                source: 'thread',
              },
            ],
          },
        ],
      }),
    );

    await waitFor(() => {
      expect(result.current.dockEntities.length).toBeGreaterThan(0);
    });

    const program = result.current.dockEntities.find((entity) => entity.kind === 'program');
    expect(program).toBeTruthy();

    act(() => {
      result.current.onSelectEntity(program!);
    });

    expect(result.current.canvasContext.activeProgramIds).toContain('program-1');
  });

  it('does not surface generic workspace campaigns/programs in the dock without a thread payload', async () => {
    const { result } = renderHook(() =>
      usePhilCanvas({
        nonprofitId: 'np-1',
        activeConversationId: 'conv-3',
        messages: [],
      }),
    );

    await waitFor(() => {
      expect(vi.mocked(campaignsApi.listOrdered)).toHaveBeenCalled();
    });

    expect(result.current.dockEntities).toEqual([]);
  });
});
