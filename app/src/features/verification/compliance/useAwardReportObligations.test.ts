import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('@api', () => ({
  grantsApi: {
    listApplicationsEnriched: vi.fn(),
    listMilestones: vi.fn(),
    list: vi.fn(),
  },
  grantMilestonesApi: {
    listForNonprofit: vi.fn(),
  },
}));

import { grantMilestonesApi, grantsApi } from '@api';
import { useAwardReportObligations } from './useAwardReportObligations';

const listApps = vi.mocked(grantsApi.listApplicationsEnriched);
const listWave2Ms = vi.mocked(grantsApi.listMilestones);
const listGrants = vi.mocked(grantsApi.list);
const listAppMs = vi.mocked(grantMilestonesApi.listForNonprofit);

describe('useAwardReportObligations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listApps.mockResolvedValue({ data: [], error: null });
    listAppMs.mockResolvedValue({ data: [], error: null });
    listWave2Ms.mockResolvedValue({ data: [], error: null });
    listGrants.mockResolvedValue({ data: [], error: null } as never);
  });

  it('stands ready and empty without network reads when nonprofitId is null', () => {
    const { result } = renderHook(() => useAwardReportObligations(null));
    expect(result.current.slice.read).toEqual({ state: 'ready', error: null });
    expect(listApps).not.toHaveBeenCalled();
  });

  it('loads awarded applications, cross-org milestones, and per-award Wave 2 milestones', async () => {
    listApps.mockResolvedValueOnce({
      data: [
        { id: 'app-awarded', status: 'awarded', grant_opportunity: { title: 'Arts Grant' } },
        { id: 'app-open', status: 'drafting', grant_opportunity: { title: 'Draft Grant' } },
      ] as never,
      error: null,
    });
    listAppMs.mockResolvedValueOnce({
      data: [
        { id: 'ams-1', application_id: 'app-awarded', title: 'Interim', due_date: '2026-12-01' },
      ] as never,
      error: null,
    });
    listWave2Ms.mockResolvedValueOnce({
      data: [
        {
          id: 'ms-1',
          application_id: 'app-awarded',
          kind: 'report',
          title: 'Final report',
          due_date: '2027-03-01',
        },
      ] as never,
      error: null,
    });

    const { result } = renderHook(() => useAwardReportObligations('np-1'));
    expect(result.current.slice.read.state).toBe('loading');

    await waitFor(() => expect(result.current.slice.read.state).toBe('ready'));
    expect(listWave2Ms).toHaveBeenCalledTimes(1);
    expect(listWave2Ms).toHaveBeenCalledWith('app-awarded');
    expect(result.current.slice.applications).toHaveLength(2);
    expect(result.current.slice.applicationMilestones).toHaveLength(1);
    expect(result.current.slice.grantMilestones).toHaveLength(1);
  });

  it('surfaces error honestly on failed primary read and recovers on reload', async () => {
    listApps.mockResolvedValueOnce({
      data: [],
      error: { message: 'Applications RLS denied' },
    });
    const { result } = renderHook(() => useAwardReportObligations('np-1'));

    await waitFor(() => expect(result.current.slice.read.state).toBe('failed'));
    expect(result.current.slice.read.error).toBe('Applications RLS denied');

    listApps.mockResolvedValueOnce({ data: [], error: null });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.slice.read.state).toBe('ready'));
  });
});
