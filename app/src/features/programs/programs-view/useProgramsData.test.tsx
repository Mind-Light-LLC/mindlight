import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listPrograms = vi.fn();
const updateProgram = vi.fn();
const createProgram = vi.fn();
const deleteProgram = vi.fn();
const listCampaigns = vi.fn();
const listLocations = vi.fn();
const listTeam = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@api', () => ({
  api: { query: vi.fn() },
  programsApi: {
    list: (...args: unknown[]) => listPrograms(...args),
    update: (...args: unknown[]) => updateProgram(...args),
    create: (...args: unknown[]) => createProgram(...args),
    delete: (...args: unknown[]) => deleteProgram(...args),
  },
  campaignsApi: { listOrdered: (...args: unknown[]) => listCampaigns(...args) },
  nonprofitLocationsApi: { list: (...args: unknown[]) => listLocations(...args) },
  teamApi: { list: (...args: unknown[]) => listTeam(...args) },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

import { useProgramsData } from './useProgramsData';

describe('useProgramsData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPrograms.mockResolvedValue({
      data: { programs: [{ id: 'p-1', name: 'Helpline', status: 'active' }] },
      error: null,
    });
    listCampaigns.mockResolvedValue({ data: [], error: null });
    listLocations.mockResolvedValue({ data: [], error: null });
    listTeam.mockResolvedValue({ data: [] });
  });

  it('persists pause and resume through programsApi.update and acknowledges via useToast', async () => {
    const onRefresh = vi.fn();
    updateProgram
      .mockResolvedValueOnce({
        data: { program: { id: 'p-1', name: 'Helpline', status: 'paused' } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { program: { id: 'p-1', name: 'Helpline', status: 'active' } },
        error: null,
      });

    const { result } = renderHook(() =>
      useProgramsData({
        nonprofit: { id: 'org-1' },
        showPremiumModuleExplainer: false,
        onRefresh,
        programActivitySignal: 0,
        editingProgram: null,
        setWizardOpen: vi.fn(),
        setEditingProgram: vi.fn(),
        setSeedProgram: vi.fn(),
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handleArchive({ id: 'p-1', name: 'Helpline', status: 'active' });
    });

    expect(updateProgram).toHaveBeenCalledWith('org-1', 'p-1', { status: 'paused' });
    expect(result.current.programs[0]).toMatchObject({ id: 'p-1', status: 'paused' });
    expect(toastSuccess).toHaveBeenCalledWith('Program "Helpline" paused');
    expect(onRefresh).toHaveBeenCalled();

    await act(async () => {
      await result.current.handleArchive({ id: 'p-1', name: 'Helpline', status: 'paused' });
    });

    expect(updateProgram).toHaveBeenLastCalledWith('org-1', 'p-1', { status: 'active' });
    expect(result.current.programs[0]).toMatchObject({ id: 'p-1', status: 'active' });
    expect(toastSuccess).toHaveBeenCalledWith('Program "Helpline" resumed');
  });

  it('surfaces an error toast when pausing or deleting fails instead of failing silently', async () => {
    updateProgram.mockResolvedValueOnce({ data: null, error: { message: 'Permission denied' } });
    deleteProgram.mockRejectedValueOnce(new Error('Cannot delete active enrollment program'));

    const { result } = renderHook(() =>
      useProgramsData({
        nonprofit: { id: 'org-1' },
        showPremiumModuleExplainer: false,
        onRefresh: vi.fn(),
        programActivitySignal: 0,
        editingProgram: null,
        setWizardOpen: vi.fn(),
        setEditingProgram: vi.fn(),
        setSeedProgram: vi.fn(),
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handleArchive({ id: 'p-1', name: 'Helpline', status: 'active' });
    });
    expect(result.current.programs[0]).toMatchObject({ id: 'p-1', status: 'active' });
    expect(toastError).toHaveBeenCalledWith('Permission denied');

    await act(async () => {
      await result.current.handleDelete({ id: 'p-1', name: 'Helpline' });
    });
    expect(result.current.programs).toHaveLength(1);
    expect(toastError).toHaveBeenCalledWith('Cannot delete active enrollment program');
  });
});
