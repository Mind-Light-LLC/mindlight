import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listForTab = vi.hoisted(() => vi.fn());
const latestForInstalls = vi.hoisted(() => vi.fn());
const monthlyCountedUnits = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  widgetLayoutApi: { listForTab },
  taskRunsApi: { latestForInstalls, monthlyCountedUnits },
}));
vi.mock('@features/phil', () => ({
  navTargetForCitation: () => null,
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useWorkspaceWidgets } from './useWorkspaceWidgets';

const install = (id: string, kind: 'task' | 'tool') => ({
  id,
  nonprofitId: 'org-1',
  templateId: `tpl-${id}`,
  pinnedVersion: 1,
  tab: 'financials',
  position: 0,
  level: 'suggest',
  enabled: true,
  kept: false,
  schedule: null,
  parentInstallId: null,
  addedBy: null,
  name: `Widget ${id}`,
  templateAuthorNonprofitId: 'org-1',
  kind,
  descriptor: null,
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useWorkspaceWidgets', () => {
  beforeEach(() => {
    listForTab.mockReset();
    latestForInstalls.mockReset();
    monthlyCountedUnits.mockReset();
    monthlyCountedUnits.mockResolvedValue({ data: 3, error: null });
  });

  it('reads nothing and stays loading while the flag is off', () => {
    const { result } = renderHook(() => useWorkspaceWidgets('org-1', 'financials', false), {
      wrapper,
    });
    expect(result.current.state.status).toBe('loading');
    expect(result.current.allowance).toBeNull();
    expect(listForTab).not.toHaveBeenCalled();
    expect(monthlyCountedUnits).not.toHaveBeenCalled();
  });

  it('reads nothing without an org, even with the flag on', () => {
    renderHook(() => useWorkspaceWidgets('', 'financials', true), { wrapper });
    expect(listForTab).not.toHaveBeenCalled();
  });

  it('asks for runs of task installs only, and states the units used', async () => {
    listForTab.mockResolvedValue({
      data: [install('a', 'task'), install('b', 'tool')],
      error: null,
    });
    latestForInstalls.mockResolvedValue({ data: {}, error: null });

    const { result } = renderHook(() => useWorkspaceWidgets('org-1', 'donors', true), { wrapper });

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(listForTab).toHaveBeenCalledWith('org-1', 'donors');
    expect(latestForInstalls).toHaveBeenCalledWith(['a']);
    await waitFor(() =>
      expect(result.current.allowance).toEqual({
        usedUnits: 3,
        includedUnits: null,
        planName: null,
      }),
    );
  });

  it('skips the run read when the tab holds no tasks', async () => {
    listForTab.mockResolvedValue({ data: [install('b', 'tool')], error: null });

    const { result } = renderHook(() => useWorkspaceWidgets('org-1', 'programs', true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(latestForInstalls).not.toHaveBeenCalled();
  });

  it('shows the grid error, not empty cards, when the run read fails', async () => {
    listForTab.mockResolvedValue({ data: [install('a', 'task')], error: null });
    latestForInstalls.mockResolvedValue({ data: null, error: new Error('runs unavailable') });

    const { result } = renderHook(() => useWorkspaceWidgets('org-1', 'financials', true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.state.status).toBe('error'));
  });

  it('shows the grid error when the layout read fails', async () => {
    listForTab.mockResolvedValue({ data: null, error: new Error('forbidden') });

    const { result } = renderHook(() => useWorkspaceWidgets('org-1', 'financials', true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.state.status).toBe('error'));
    expect(latestForInstalls).not.toHaveBeenCalled();
  });
});
