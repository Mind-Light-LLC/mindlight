import { describe, it, expect, vi, beforeEach } from 'vitest';
import { intelligenceApi } from './intelligence';
import { PHIL_OPS_SUPABASE_FUNCTION } from './intelligence/philSupabaseFunctionNames';

vi.mock('./dataCensus', () => ({
  getDataCensus: vi.fn().mockResolvedValue({ completeness: 'high' }),
}));

vi.mock('../client', () => ({
  default: {
    invoke: vi.fn(),
    rpc: vi.fn(),
    get: vi.fn(),
    insert: vi.fn(),
    query: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('intelligenceApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('semanticSearch invokes semantic-search', async () => {
    api.invoke.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.semanticSearch({ query: 'education' });
    expect(api.invoke).toHaveBeenCalledWith('semantic-search', { query: 'education' });
  });

  it('generateEmbedding returns not deployed until service exists', async () => {
    const result = await intelligenceApi.generateEmbedding('climate change');
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect((result.error as Error).message).toContain('not yet deployed');
  });

  it('collectiveDiscovery calls rpc', async () => {
    api.rpc.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.collectiveDiscovery({ nonprofitId: 'np-1' });
    expect(api.rpc).toHaveBeenCalledWith('scary_accurate_discovery', { nonprofitId: 'np-1' });
  });

  it('getMissionEmbedding seeds CNI from the Voyage embedding_v3 column', async () => {
    // Not mission_embedding: that 768-dim Gemini column is non-null on 0 of 69 live
    // rows, so seeding from it handed scary_accurate_discovery a NULL vector.
    api.get.mockResolvedValueOnce({ data: { embedding_v3: [0.1] }, error: null });
    await intelligenceApi.getMissionEmbedding('np-1');
    expect(api.get).toHaveBeenCalledWith('nonprofits', 'np-1', { select: 'embedding_v3' });
  });

  it('trackInteraction inserts analytics event', async () => {
    api.insert.mockResolvedValueOnce({ data: {}, error: null });
    await intelligenceApi.trackInteraction({ event_name: 'phil_chat', profile_id: 'u1' });
    expect(api.insert).toHaveBeenCalledWith('analytics_events', {
      event_name: 'phil_chat',
      profile_id: 'u1',
    });
  });

  // ── ImpactSearch™ v3 Tests ────────────────────────────────────────

  it('trackSearchClick calls record_search_click rpc', async () => {
    api.rpc.mockResolvedValueOnce({ data: null, error: null });
    await intelligenceApi.trackSearchClick('query-123', 'np-456');
    expect(api.rpc).toHaveBeenCalledWith('record_search_click', {
      p_query_id: 'query-123',
      p_nonprofit_id: 'np-456',
    });
  });

  it('getSearchHistory queries search_queries table', async () => {
    api.query.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.getSearchHistory('user-1', 10);
    expect(api.query).toHaveBeenCalledWith('search_queries', expect.any(Function));
  });

  it('getSearchSuggestions calls get_search_suggestions rpc', async () => {
    api.rpc.mockResolvedValueOnce({
      data: [{ suggestion: 'food banks', source: 'popular' }],
      error: null,
    });
    await intelligenceApi.getSearchSuggestions('food', 'user-1');
    expect(api.rpc).toHaveBeenCalledWith('get_search_suggestions', {
      prefix: 'food',
      p_profile_id: 'user-1',
      limit_count: 8,
    });
  });

  it('getSearchSuggestions handles null profileId', async () => {
    api.rpc.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.getSearchSuggestions('edu');
    expect(api.rpc).toHaveBeenCalledWith('get_search_suggestions', {
      prefix: 'edu',
      p_profile_id: null,
      limit_count: 8,
    });
  });

  it('findSimilarNonprofits calls find_similar_nonprofits rpc with defaults', async () => {
    api.rpc.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.findSimilarNonprofits('np-1');
    expect(api.rpc).toHaveBeenCalledWith('find_similar_nonprofits', {
      target_nonprofit_id: 'np-1',
      similarity_threshold: 0.6,
      limit_count: 15,
      exclude_existing_relationships: true,
    });
  });

  it('findSimilarNonprofits passes custom options', async () => {
    api.rpc.mockResolvedValueOnce({ data: [], error: null });
    await intelligenceApi.findSimilarNonprofits('np-1', {
      threshold: 0.8,
      limit: 5,
      excludeExisting: false,
    });
    expect(api.rpc).toHaveBeenCalledWith('find_similar_nonprofits', {
      target_nonprofit_id: 'np-1',
      similarity_threshold: 0.8,
      limit_count: 5,
      exclude_existing_relationships: false,
    });
  });

  it('getAssistantRuntime invokes phil-ops runtime action and merges data census', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { runtimeVersion: 'rv1', generatedAt: '2026-04-01T00:00:00.000Z' },
      error: null,
    });

    const result = await intelligenceApi.getAssistantRuntime({
      nonprofitId: 'np-1',
      assistantKey: 'phil',
      capabilityKey: 'org.strategy',
    });

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'runtime',
      nonprofitId: 'np-1',
      assistantKey: 'phil',
      taskId: undefined,
      capabilityKey: 'org.strategy',
      conversationId: undefined,
    });
    expect(result.data).toMatchObject({
      runtimeVersion: 'rv1',
      dataCensus: { completeness: 'high' },
    });
  });

  it('listMemoryEntries invokes memory-list action and unwraps entries', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { entries: [{ id: 'mem-1' }], nextCursor: 'cursor-1' },
      error: null,
    });

    const result = await intelligenceApi.listMemoryEntries('np-1', {
      assistantKey: 'phil',
      status: 'candidate',
    });

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-list',
      nonprofitId: 'np-1',
      filters: {
        assistantKey: 'phil',
        status: 'candidate',
      },
    });
    expect(result.data).toEqual([{ id: 'mem-1' }]);
    expect(result.nextCursor).toBe('cursor-1');
  });

  it('getPhilMemoryQuotaStatus invokes memory-quota-status and maps payload', async () => {
    api.invoke.mockResolvedValueOnce({
      data: {
        usage_bytes: 1024,
        quota_bytes: 1048576,
        remaining_bytes: 1047552,
        percent_used: 0.1,
        breakdown: {
          candidate_bytes: 512,
          active_bytes: 256,
          approved_bytes: 256,
          document_bytes: 128,
        },
      },
      error: null,
    });

    const result = await intelligenceApi.getPhilMemoryQuotaStatus('np-1');

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-quota-status',
      nonprofitId: 'np-1',
    });
    expect(result.data).toMatchObject({
      usageBytes: 1024,
      quotaBytes: 1048576,
      remainingBytes: 1047552,
      percentUsed: 0.1,
      breakdown: {
        candidateBytes: 512,
        activeBytes: 256,
        approvedBytes: 256,
        documentBytes: 128,
      },
    });
  });

  it('memory document helpers route through phil-ops', async () => {
    api.invoke
      .mockResolvedValueOnce({ data: { id: 'doc-1' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'doc-1', content: 'Updated' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'doc-1', content: 'Compiled' }, error: null });

    await intelligenceApi.getMemoryDocument('np-1');
    await intelligenceApi.saveMemoryDocument({
      nonprofit_id: 'np-1',
      content: 'Updated',
      expectedEntityVersion: 2,
    });
    await intelligenceApi.compileMemoryDocumentFromEntries('np-1');

    expect(api.invoke).toHaveBeenNthCalledWith(1, PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-document-get',
      nonprofitId: 'np-1',
      scope: 'nonprofit',
      visibility: 'team',
    });
    expect(api.invoke).toHaveBeenNthCalledWith(2, PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-document-save',
      nonprofitId: 'np-1',
      runtimeVersion: null,
      expectedEntityVersion: 2,
      payload: {
        nonprofit_id: 'np-1',
        content: 'Updated',
        expectedEntityVersion: 2,
      },
    });
    expect(api.invoke).toHaveBeenNthCalledWith(3, PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-document-compile-from-entries',
      nonprofitId: 'np-1',
      scope: 'nonprofit',
      visibility: 'team',
    });
  });

  it('createMemoryEntry invokes memory-promote action', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'mem-2' }, error: null });

    await intelligenceApi.createMemoryEntry({
      nonprofit_id: 'np-1',
      content: 'Board prefers monthly reviews.',
    });

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-promote',
      nonprofitId: 'np-1',
      runtimeVersion: null,
      payload: {
        nonprofit_id: 'np-1',
        content: 'Board prefers monthly reviews.',
      },
    });
  });

  it('updateMemoryEntry invokes memory-update action with stale-write guard fields', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'mem-1' }, error: null });

    await intelligenceApi.updateMemoryEntry('mem-1', {
      status: 'approved',
      entity_version: 3,
      runtimeVersion: 'rv1',
    });

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'memory-update',
      id: 'mem-1',
      runtimeVersion: 'rv1',
      expectedEntityVersion: 3,
      payload: {
        status: 'approved',
        entity_version: 3,
        runtimeVersion: 'rv1',
      },
    });
  });

  it('listWorkItems invokes work-item-list action', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { items: [{ id: 'wi-1' }], nextCursor: null },
      error: null,
    });

    const result = await intelligenceApi.listWorkItems('np-1', { status: 'pending_approval' });

    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-list',
      nonprofitId: 'np-1',
      filters: { status: 'pending_approval' },
    });
    expect(result.data).toEqual([{ id: 'wi-1' }]);
  });

  it('getWorkItemById invokes work-item-get action', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'wi-1' }, error: null });
    await intelligenceApi.getWorkItemById('wi-1');
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-get',
      id: 'wi-1',
    });
  });

  it('createWorkItem invokes work-item-create action', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'wi-2' }, error: null });
    await intelligenceApi.createWorkItem({ nonprofit_id: 'np-1', title: 'Review grant draft' });
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-create',
      nonprofitId: 'np-1',
      runtimeVersion: null,
      payload: { nonprofit_id: 'np-1', title: 'Review grant draft' },
    });
  });

  it('approveWorkItem invokes work-item-approve action', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'wi-1' }, error: null });
    await intelligenceApi.approveWorkItem({
      workItemId: 'wi-1',
      approverId: 'user-1',
      expectedEntityVersion: 4,
    });
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-approve',
      workItemId: 'wi-1',
      approverId: 'user-1',
      resolutionNote: undefined,
      executedResult: undefined,
      expectedEntityVersion: 4,
      runtimeVersion: null,
    });
  });

  it('rejectWorkItem invokes work-item-reject action', async () => {
    api.invoke.mockResolvedValueOnce({ data: { id: 'wi-1' }, error: null });
    await intelligenceApi.rejectWorkItem({
      workItemId: 'wi-1',
      resolutionNote: 'Needs more detail',
      expectedEntityVersion: 2,
      runtimeVersion: 'rv2',
    });
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-reject',
      workItemId: 'wi-1',
      resolutionNote: 'Needs more detail',
      expectedEntityVersion: 2,
      runtimeVersion: 'rv2',
    });
  });

  it('listAssistantRuns invokes run-list action', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { runs: [{ id: 'run-1' }], nextCursor: 'run-cursor' },
      error: null,
    });
    const result = await intelligenceApi.listAssistantRuns('np-1', { assistantKey: 'phil' });
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'run-list',
      nonprofitId: 'np-1',
      filters: { assistantKey: 'phil' },
    });
    expect(result.data).toEqual([{ id: 'run-1' }]);
    expect(result.nextCursor).toBe('run-cursor');
  });

  it('getPhilContextBundle invokes getContextBundle', async () => {
    api.invoke.mockResolvedValueOnce({
      data: { schemaVersion: '1.0.0', bundle: { nonprofitId: 'np-1' } },
      error: null,
    });
    const result = await intelligenceApi.getPhilContextBundle({
      nonprofitId: 'np-1',
      conversationId: 'cc-1',
    });
    expect(api.invoke).toHaveBeenCalledWith(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'getContextBundle',
      nonprofitId: 'np-1',
      conversationId: 'cc-1',
    });
    const payload = (result as { data?: { bundle?: { nonprofitId?: string } } }).data;
    expect(payload?.bundle?.nonprofitId).toBe('np-1');
  });
});
