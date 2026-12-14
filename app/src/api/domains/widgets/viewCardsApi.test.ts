import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('../../client', () => ({
  api: {
    supabase: {
      auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
      from: (...args: unknown[]) => mockFrom(...args),
      rpc: (...args: unknown[]) => mockRpc(...args),
    },
  },
}));

import { viewCardsApi } from './viewCardsApi';
import type { CustomViewDescriptor } from './viewCardsApi';

const SAMPLE_DESCRIPTOR: CustomViewDescriptor = {
  version: 1,
  kind: 'view',
  title: 'Grant timeline',
  subtitle: 'Open and awarded grants across deadlines',
  tab: 'grants',
  units: 2,
  spec: {
    dataset: 'grants',
    mark: 'gantt',
    dimension: 'title',
    measure: 'amount_requested',
  },
};

function makeChain(result: { data: unknown; error: { message: string; code?: string } | null }) {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ['select', 'eq', 'is', 'in', 'order', 'limit', 'update']) {
    chain[method] = vi.fn(() => chain);
  }
  return chain;
}

describe('viewCardsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
    });
  });

  it('saves a custom view card through save_custom_view_widget and returns a view.<uuid> key', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        templateId: '22222222-2222-4222-8222-222222222222',
        installId: '33333333-3333-4333-8333-333333333333',
      },
      error: null,
    });

    const saved = await viewCardsApi.saveCustomCard({
      nonprofitId: 'pacific-harbor-community-trust',
      descriptor: SAMPLE_DESCRIPTOR,
      viewerScope: 'directors_and_up',
      provenance: {
        provider: 'anthropic',
        modelId: 'claude-sonnet-4-6',
        promptSha256: 'a'.repeat(64),
        proposedAt: '2026-11-14T22:00:00Z',
      },
    });

    expect(saved.error).toBeNull();
    expect(saved.data).toEqual({
      templateId: '22222222-2222-4222-8222-222222222222',
      installId: '33333333-3333-4333-8333-333333333333',
      cardKey: 'view.33333333-3333-4333-8333-333333333333',
    });
    expect(mockRpc).toHaveBeenCalledWith(
      'save_custom_view_widget',
      expect.objectContaining({
        p_nonprofit_id: 'pacific-harbor-community-trust',
        p_viewer_scope: 'directors_and_up',
        p_provider: 'anthropic',
      }),
    );
  });

  it('hydrates installed view cards joined with their view templates', async () => {
    const installsChain = makeChain({
      data: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          nonprofit_id: 'pacific-harbor-community-trust',
          template_id: '22222222-2222-4222-8222-222222222222',
          added_by: '11111111-1111-4111-8111-111111111111',
          tab: 'grants',
          page_id: null,
          viewer_scope: 'staff_and_up',
          retired_at: null,
          deleted_at: null,
          created_at: '2026-11-14T22:05:00Z',
        },
      ],
      error: null,
    });
    const templatesChain = makeChain({
      data: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          author_nonprofit_id: 'pacific-harbor-community-trust',
          name: 'Grant timeline',
          summary: 'Open and awarded grants across deadlines',
          kind: 'view',
          descriptor: SAMPLE_DESCRIPTOR,
          visibility: 'shared',
          review_status: 'listed',
          deleted_at: null,
          created_at: '2026-11-14T22:05:00Z',
        },
      ],
      error: null,
    });
    mockFrom.mockImplementation((table: string) =>
      table === 'task_installs' ? installsChain : templatesChain,
    );

    const res = await viewCardsApi.listInstalledForPage(
      'pacific-harbor-community-trust',
      'grants',
      null,
    );
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.data?.[0]?.cardKey).toBe('view.33333333-3333-4333-8333-333333333333');
    expect(res.data?.[0]?.viewerScope).toBe('staff_and_up');
    expect(res.data?.[0]?.shared).toBe(true);
  });

  it('maps 42501 leadership or verification refusal on publishSharedTemplate to forbidden', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'Only leadership can share cards publicly' },
    });

    const res = await viewCardsApi.publishSharedTemplate(
      'pacific-harbor-community-trust',
      '22222222-2222-4222-8222-222222222222',
      true,
    );
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe('forbidden');
    expect(res.error?.message).toBe('Only leadership can share cards publicly');
  });

  it('reports forbidden when updateViewerScope touches zero rows under RLS', async () => {
    mockFrom.mockReturnValueOnce(makeChain({ data: [], error: null }));

    const res = await viewCardsApi.updateViewerScope(
      'pacific-harbor-community-trust',
      '33333333-3333-4333-8333-333333333333',
      'leadership_only',
    );
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe('forbidden');
  });
});
