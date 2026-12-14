import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const getMission = vi.fn();
const listPillars = vi.fn();
const listAspirations = vi.fn();
const queryPrograms = vi.fn();
const queryWorkspaceGrants = vi.fn();
const queryDonationsSummary = vi.fn();
const listMemoryEntries = vi.fn();
const getMemoryDocument = vi.fn();

vi.mock('@api', () => ({
  getNonprofitById: async (id: string) => ({ name: `Organization ${id}` }),
  missionLedger: {
    getMission: (...args: unknown[]) => getMission(...args),
    listPillars: (...args: unknown[]) => listPillars(...args),
    listAspirations: (...args: unknown[]) => listAspirations(...args),
  },
  queryPrograms: (...args: unknown[]) => queryPrograms(...args),
  queryWorkspaceGrants: (...args: unknown[]) => queryWorkspaceGrants(...args),
  queryDonationsSummary: (...args: unknown[]) => queryDonationsSummary(...args),
  intelligenceApi: {
    listMemoryEntries: (...args: unknown[]) => listMemoryEntries(...args),
    getMemoryDocument: (...args: unknown[]) => getMemoryDocument(...args),
  },
}));

import { useBodyOfKnowledge } from './useBodyOfKnowledge';

describe('useBodyOfKnowledge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMission.mockResolvedValue({
      data: { mission_statement: 'Verified light.' },
      error: null,
    });
    listPillars.mockResolvedValue({ data: [], error: null });
    listAspirations.mockResolvedValue({ data: [], error: null });
    queryPrograms.mockResolvedValue({ data: [], error: null });
    queryWorkspaceGrants.mockResolvedValue({ data: [], error: null });
    queryDonationsSummary.mockResolvedValue({ data: null, error: null });
    listMemoryEntries.mockResolvedValue({ data: [], error: null });
    getMemoryDocument.mockResolvedValue({ data: { id: 'doc-1', content: 'About.' }, error: null });
  });

  it('loads all sources in parallel and composes sections', async () => {
    const { result } = renderHook(() =>
      useBodyOfKnowledge({ isOpen: true, nonprofitId: 'org-1', team: [] }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getMission).toHaveBeenCalledWith('org-1');
    expect(queryPrograms).toHaveBeenCalledWith('org-1');
    const identity = result.current.sections.find((section) => section.id === 'identity');
    expect(identity?.facts[0]?.value).toBe('Verified light.');
    expect(result.current.document?.content).toBe('About.');
  });

  it('fires no fetches while closed or without a nonprofit id', () => {
    renderHook(() => useBodyOfKnowledge({ isOpen: false, nonprofitId: 'org-1', team: [] }));
    renderHook(() => useBodyOfKnowledge({ isOpen: true, nonprofitId: undefined, team: [] }));
    expect(getMission).not.toHaveBeenCalled();
    expect(getMemoryDocument).not.toHaveBeenCalled();
  });

  it('sets loading false when a source fails', async () => {
    queryPrograms.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() =>
      useBodyOfKnowledge({ isOpen: true, nonprofitId: 'org-1', team: [] }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Could not load the organization record. Try again.');
  });

  it('distinguishes a returned read error from an empty record and retries', async () => {
    queryPrograms.mockResolvedValueOnce({ data: null, error: new Error('unavailable') });
    const { result } = renderHook(() =>
      useBodyOfKnowledge({ isOpen: true, nonprofitId: 'org-1', team: [] }),
    );
    await waitFor(() => expect(result.current.error).toBe('Could not load programs. Try again.'));
    expect(result.current.profile.name).toBeNull();
    await act(() => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.profile.name).toBe('Organization org-1');
  });

  it('keeps a failed About read separate from the record and retries it', async () => {
    getMemoryDocument.mockResolvedValueOnce({ data: null, error: new Error('unavailable') });
    const { result } = renderHook(() =>
      useBodyOfKnowledge({ isOpen: true, nonprofitId: 'org-1', team: [] }),
    );
    await waitFor(() => expect(result.current.documentError).toMatch(/Could not load the About/));
    expect(result.current.error).toBeNull();
    expect(result.current.profile.name).toBe('Organization org-1');
    await act(() => result.current.reloadDocument());
    expect(result.current.documentError).toBeNull();
    expect(result.current.document?.content).toBe('About.');
  });

  it('ignores old organization records and About responses after a switch', async () => {
    let resolveMission: (value: unknown) => void = () => {};
    let resolveDocument: (value: unknown) => void = () => {};
    getMission.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMission = resolve;
        }),
    );
    getMemoryDocument.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDocument = resolve;
        }),
    );
    const { result, rerender } = renderHook(
      ({ nonprofitId }) => useBodyOfKnowledge({ isOpen: true, nonprofitId, team: [] }),
      { initialProps: { nonprofitId: 'org-1' } },
    );
    rerender({ nonprofitId: 'org-2' });
    await waitFor(() => expect(result.current.profile.name).toBe('Organization org-2'));
    await act(async () => {
      resolveMission({ data: { mission_statement: 'Old organization mission' }, error: null });
      resolveDocument({ data: { content: 'Old organization About' }, error: null });
    });
    expect(result.current.profile.name).toBe('Organization org-2');
    expect(JSON.stringify(result.current.sections)).not.toContain('Old organization');
    expect(result.current.document?.content).toBe('About.');
  });
});
