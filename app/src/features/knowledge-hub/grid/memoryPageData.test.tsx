import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getNonprofitById: vi.fn(),
  queryPrograms: vi.fn(),
}));
const hub = vi.hoisted(() => ({
  team: [{ full_name: 'Rosa Tran', role: 'board_member' }],
  identityLoading: false,
  identityError: null as string | null,
  reloadIdentity: vi.fn(),
  exporting: false,
  exportError: null as string | null,
  handleExportBundle: vi.fn(),
}));

vi.mock('@api', () => api);
vi.mock('../useKnowledgeHubController', () => ({
  useKnowledgeHubController: () => hub,
}));

import { MemoryPageDataProvider, useMemoryPageData, useMemoryPageReads } from './memoryPageData';

function Harness({ edit = vi.fn() }: { edit?: (tabId: string) => void }) {
  const data = useMemoryPageReads('np-1', edit);
  return (
    <MemoryPageDataProvider value={data}>
      <Consumer />
    </MemoryPageDataProvider>
  );
}

function Consumer() {
  const data = useMemoryPageData();
  return (
    <div>
      <span data-testid="states">{`${data.org.state}:${data.programs.state}:${data.team.state}`}</span>
      <span data-testid="counts">{`${data.programs.value.length}:${data.team.value.length}`}</span>
      <button type="button" onClick={data.org.retry}>
        retry-org
      </button>
      <button type="button" onClick={data.programs.retry}>
        retry-programs
      </button>
      <button type="button" onClick={data.team.retry}>
        retry-team
      </button>
      <button type="button" onClick={data.download.run}>
        download
      </button>
    </div>
  );
}

describe('memoryPageData', () => {
  beforeEach(() => {
    api.getNonprofitById.mockReset();
    api.queryPrograms.mockReset();
    hub.identityLoading = false;
    hub.identityError = null;
    hub.reloadIdentity.mockReset();
    hub.handleExportBundle.mockReset();
  });

  it('loads org, filtered programs, team, and retry/download handlers', async () => {
    api.getNonprofitById.mockResolvedValue({ name: 'Harbor Arts' });
    api.queryPrograms.mockResolvedValue({
      data: [
        { name: ' Stage ', status: 'active', updatedAt: '2026-11-01T00:00:00Z' },
        { name: '' },
      ],
      error: null,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('states')).toHaveTextContent('ready:ready:ready'),
    );
    expect(screen.getByTestId('counts')).toHaveTextContent('1:1');

    fireEvent.click(screen.getByText('retry-team'));
    expect(hub.reloadIdentity).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('download'));
    expect(hub.handleExportBundle).toHaveBeenCalledTimes(1);
  });

  it('surfaces failed reads independently and guards missing provider', async () => {
    api.getNonprofitById.mockResolvedValue('not-an-object');
    api.queryPrograms.mockResolvedValue({ data: null, error: new Error('boom') });
    hub.identityError = 'team failed';

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('states')).toHaveTextContent('ready:failed:failed'),
    );

    expect(() => render(<Consumer />)).toThrow(
      'Memory cards must be drawn inside MemoryPageDataProvider.',
    );
  });
});
