/**
 * useRescaffoldWorkspace: the bare-grant repair path.
 *
 * Proves the wiring the panel test cannot: the rebuild derives seeds with the
 * intake's buildWorkspaceFromExtract, hands them to the idempotent
 * grantsApi.scaffoldWorkspace, mirrors milestones, and busts the sections
 * cache so the launcher's canOpen flips without a reload.
 */
import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@api', () => ({
  grantsApi: {
    readSolicitationParsed: vi.fn(),
    scaffoldWorkspace: vi.fn(),
  },
}));

const syncMock = vi.fn();
vi.mock('./syncNofoTimelineMilestones', () => ({
  syncNofoTimelineMilestones: (...args: unknown[]) => syncMock(...args),
}));

import { useRescaffoldWorkspace } from './useRescaffoldWorkspace';
import { sectionQueryKey } from '../../hooks/useGrantSections';
import { grantsApi } from '@api';

const mockApi = grantsApi as unknown as {
  readSolicitationParsed: ReturnType<typeof vi.fn>;
  scaffoldWorkspace: ReturnType<typeof vi.fn>;
};

/** A stored parse that derives exactly one narrative section plus milestones. */
const PARSED_NOFO = {
  application_tasks: {
    narrative: [{ task: 'Project Narrative', description: 'Describe the project.' }],
  },
  timeline: { application_deadline: '2026-10-01' },
};

const createHarness = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return { wrapper, invalidateSpy };
};

describe('useRescaffoldWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports canRescaffold when the stored parse derives sections', async () => {
    mockApi.readSolicitationParsed.mockResolvedValue({ data: PARSED_NOFO, error: null });
    const { wrapper } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-1', nonprofitId: 'np-1', enabled: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.canRescaffold).toBe(true));
    expect(mockApi.readSolicitationParsed).toHaveBeenCalledWith('app-1');
  });

  it('rebuilds: derives seeds, scaffolds, mirrors milestones, busts the sections cache', async () => {
    mockApi.readSolicitationParsed.mockResolvedValue({ data: PARSED_NOFO, error: null });
    mockApi.scaffoldWorkspace.mockResolvedValue({
      sectionIds: ['sec-1'],
      milestoneIds: [],
      skipped: false,
    });
    syncMock.mockResolvedValue(undefined);
    const { wrapper, invalidateSpy } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-1', nonprofitId: 'np-1', enabled: true }),
      { wrapper },
    );

    let outcome;
    await act(async () => {
      outcome = await result.current.rescaffold();
    });

    expect(outcome).toEqual({ scaffolded: true, sectionCount: 1, reason: 'scaffolded' });
    const call = mockApi.scaffoldWorkspace.mock.calls[0][0];
    expect(call.applicationId).toBe('app-1');
    expect(call.nonprofitId).toBe('np-1');
    expect(call.sections).toHaveLength(1);
    expect(call.sections[0]).toMatchObject({
      title: 'Project Narrative',
      question_text: 'Describe the project.',
      kind: 'narrative',
    });
    expect(
      call.milestones.some((m: { due_date: string | null }) => m.due_date === '2026-10-01'),
    ).toBe(true);
    expect(syncMock).toHaveBeenCalledWith({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      milestones: call.milestones,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sectionQueryKey('app-1') });
  });

  it('is honest when a peer already scaffolded: no duplicate rows, cache still busted', async () => {
    mockApi.readSolicitationParsed.mockResolvedValue({ data: PARSED_NOFO, error: null });
    mockApi.scaffoldWorkspace.mockResolvedValue({
      sectionIds: [],
      milestoneIds: [],
      skipped: true,
    });
    const { wrapper, invalidateSpy } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-1', nonprofitId: 'np-1', enabled: true }),
      { wrapper },
    );

    let outcome;
    await act(async () => {
      outcome = await result.current.rescaffold();
    });

    expect(outcome).toEqual({ scaffolded: false, sectionCount: 0, reason: 'already_scaffolded' });
    expect(syncMock).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: sectionQueryKey('app-1') });
  });

  it('reports the honest empty case when no parse is stored', async () => {
    mockApi.readSolicitationParsed.mockResolvedValue({ data: null, error: null });
    const { wrapper } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-2', nonprofitId: 'np-1', enabled: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.canRescaffold).toBe(false);

    let outcome;
    await act(async () => {
      outcome = await result.current.rescaffold();
    });
    expect(outcome).toEqual({ scaffolded: false, sectionCount: 0, reason: 'no_parsed_nofo' });
    expect(mockApi.scaffoldWorkspace).not.toHaveBeenCalled();
  });

  it('reports the honest empty case when the parse yields zero sections', async () => {
    const timelineOnly = { timeline: { application_deadline: '2026-10-01' } };
    mockApi.readSolicitationParsed.mockResolvedValue({ data: timelineOnly, error: null });
    const { wrapper } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-3', nonprofitId: 'np-1', enabled: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.canRescaffold).toBe(false);

    let outcome;
    await act(async () => {
      outcome = await result.current.rescaffold();
    });
    expect(outcome).toEqual({ scaffolded: false, sectionCount: 0, reason: 'no_sections_in_nofo' });
    expect(mockApi.scaffoldWorkspace).not.toHaveBeenCalled();
  });

  it('fails closed without a nonprofitId', async () => {
    mockApi.readSolicitationParsed.mockResolvedValue({ data: PARSED_NOFO, error: null });
    const { wrapper } = createHarness();

    const { result } = renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-4', nonprofitId: null, enabled: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.checking).toBe(false));
    // A derivable parse without an org id still may not offer the door.
    expect(result.current.canRescaffold).toBe(false);

    let outcome;
    await act(async () => {
      outcome = await result.current.rescaffold();
    });
    expect(outcome).toEqual({ scaffolded: false, sectionCount: 0, reason: 'error' });
    expect(mockApi.scaffoldWorkspace).not.toHaveBeenCalled();
  });

  it('does not probe when the workspace is not bare', () => {
    const { wrapper } = createHarness();
    renderHook(
      () => useRescaffoldWorkspace({ applicationId: 'app-5', nonprofitId: 'np-1', enabled: false }),
      { wrapper },
    );
    expect(mockApi.readSolicitationParsed).not.toHaveBeenCalled();
  });
});
