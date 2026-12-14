import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { keyFixture, mocks, requestFixture, resetMocks } from './developersTestKit';
import { DevelopersPanel } from '../DevelopersPanel';

vi.mock('@api', async () => {
  const kit = await import('./developersTestKit');
  const m = kit.mocks;
  return {
    developerApi: {
      getApiAccess: m.getApiAccess,
      listApiKeys: m.listApiKeys,
      createApiKey: m.createApiKey,
      rotateApiKey: m.rotateApiKey,
      revokeApiKey: m.revokeApiKey,
      getApiUsage: m.getApiUsage,
      listApiRequests: m.listApiRequests,
    },
  };
});
vi.mock('@contexts/WorkspaceContext', async () => {
  const kit = await import('./developersTestKit');
  return { useWorkspace: () => kit.mocks.workspace };
});
vi.mock('@components/ui/ConfirmDialog', async () => {
  const kit = await import('./developersTestKit');
  return { useConfirmDialog: () => kit.mocks.confirm };
});

const usage = {
  days: [
    { day: '2026-11-23', calls: 30, errors: 0 },
    { day: '2026-11-24', calls: 10, errors: 4 },
  ],
  totals: { calls: 40, errors: 4, rateLimited: 2, medianLatencyMs: 85 },
  topRoutes: [{ route: '/v1/programs', calls: 25 }],
  truncated: false,
};

describe('DevelopersPanel usage', () => {
  beforeEach(resetMocks);

  it('renders totals, daily bars with errors, and top routes', async () => {
    mocks.getApiUsage.mockResolvedValue({ data: usage, error: null });
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Usage' }));
    expect(await screen.findByText('10%')).toBeInTheDocument();
    expect(mocks.getApiUsage).toHaveBeenCalledWith({ nonprofitId: 'org-1', days: 14 });
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('85 ms')).toBeInTheDocument();
    expect(screen.getByLabelText(/10 calls, 4 errors/)).toBeInTheDocument();
    expect(screen.getByText('/v1/programs')).toBeInTheDocument();
  });

  it('marks truncated totals as lower bounds', async () => {
    mocks.getApiUsage.mockResolvedValue({ data: { ...usage, truncated: true }, error: null });
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Usage' }));
    expect(await screen.findByText('at least 40')).toBeInTheDocument();
  });

  it('shows the error state with retry and the empty state', async () => {
    mocks.getApiUsage
      .mockResolvedValueOnce({ data: null, error: new Error('Usage unavailable') })
      .mockResolvedValueOnce({
        data: { ...usage, days: [], topRoutes: [], totals: { ...usage.totals, calls: 0 } },
        error: null,
      });
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Usage' }));
    expect(await screen.findByText(/Usage unavailable/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading usage' }));
    expect(await screen.findByText(/No API calls in the last 14 days/)).toBeInTheDocument();
  });
});

describe('DevelopersPanel logs', () => {
  beforeEach(resetMocks);

  it('shows the empty state with a pointer to the docs', async () => {
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(await screen.findByText(/No API calls yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'api.mindlight.studio' })).toHaveAttribute(
      'href',
      'https://api.mindlight.studio',
    );
  });

  it('filters by key and status and loads older pages', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    mocks.listApiRequests.mockImplementation(async (input: { before?: string }) => ({
      data: input.before
        ? { requests: [requestFixture('req-old', 500)], nextBefore: null }
        : { requests: [requestFixture('req-new')], nextBefore: '2026-11-24T09:00:00Z' },
      error: null,
    }));
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(await screen.findByText('req-new')).toBeInTheDocument();
    expect(screen.getByText('GET /v1/programs')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Load older' }));
    expect(await screen.findByText('req-old')).toBeInTheDocument();
    expect(screen.getByText('req-new')).toBeInTheDocument();
    expect(mocks.listApiRequests).toHaveBeenLastCalledWith(
      expect.objectContaining({ before: '2026-11-24T09:00:00Z' }),
    );
    expect(screen.queryByRole('button', { name: 'Load older' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Key' }));
    fireEvent.click(await screen.findByRole('option', { name: /Reporting/ }));
    await waitFor(() =>
      expect(mocks.listApiRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyId: 'k1', onlyErrors: false }),
      ),
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(screen.getByRole('option', { name: 'Errors' }));
    await waitFor(() =>
      expect(mocks.listApiRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyId: 'k1', onlyErrors: true, before: undefined }),
      ),
    );
  });

  it('shows a load error with retry', async () => {
    mocks.listApiRequests.mockResolvedValueOnce({ data: null, error: new Error('Log offline') });
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(await screen.findByText(/Log offline/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading requests' }));
    expect(await screen.findByText(/No API calls yet/)).toBeInTheDocument();
  });
});
