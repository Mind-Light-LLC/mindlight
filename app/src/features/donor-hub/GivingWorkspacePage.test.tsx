import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GivingWorkspacePage from './GivingWorkspacePage';

const h = vi.hoisted(() => ({
  donorStatus: 'donor' as 'loading' | 'donor' | 'none',
  profile: { user_type: 'donor' } as Record<string, unknown> | null,
  list: vi.fn(),
  model: {
    user: { id: 'user-1' },
    donations: [] as unknown[],
    donationsLoading: false,
    completedTotal: 0,
    savedOrgs: [] as unknown[],
    savedLoading: false,
    volunteerLogs: [] as unknown[],
    upcomingEvents: [] as unknown[],
    totalHours: 0,
  },
}));

vi.mock('@api', () => ({
  api: { list: h.list },
  philDonorTurn: vi.fn(),
  hasDonorPhilLiveCapability: (caps?: readonly string[] | null) =>
    Array.isArray(caps) && caps.includes('feature:donor_phil_live'),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: h.profile, profileLoading: false }),
}));

vi.mock('./hooks/useDonorContext', () => ({
  useDonorContext: () => ({ status: h.donorStatus, redirectPath: '/map' }),
}));

vi.mock('./hooks/useDonorHubModel', () => ({
  useDonorHubModel: () => h.model,
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/giving/*" element={<GivingWorkspacePage />} />
        <Route path="/map" element={<div>map page</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('GivingWorkspacePage', () => {
  beforeEach(() => {
    h.donorStatus = 'donor';
    h.profile = { user_type: 'donor' };
    h.list.mockReset().mockResolvedValue({ data: [], error: null });
  });

  it('renders the layout and Home at the index route', () => {
    renderAt('/giving');
    expect(screen.getByRole('navigation', { name: /giving workspace/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /your giving/i })).toBeInTheDocument();
  });

  it('routes each tab path to its page', () => {
    renderAt('/giving/donations');
    expect(screen.getByRole('heading', { name: 'Donations' })).toBeInTheDocument();
  });

  it('sends unknown sub-paths back to Home', () => {
    renderAt('/giving/receipts');
    expect(screen.getByRole('heading', { name: /your giving/i })).toBeInTheDocument();
  });

  it('redirects away entirely without donor context', () => {
    h.donorStatus = 'none';
    renderAt('/giving');
    expect(screen.getByText('map page')).toBeInTheDocument();
  });

  it('reads the workspace org name from the public projection first', async () => {
    h.profile = {
      user_type: 'donor',
      workspaceAccess: { accessState: 'active_member', nonprofitId: 'np-7' },
    };
    h.list.mockResolvedValue({ data: [{ id: 'np-7', name: 'River Cleanup Fund' }], error: null });

    renderAt('/giving');

    await waitFor(() =>
      expect(h.list).toHaveBeenCalledWith(
        'nonprofits_public',
        { id: 'np-7' },
        { select: 'id, name', limit: 1 },
      ),
    );
    expect(h.list).not.toHaveBeenCalledWith('nonprofits', expect.anything(), expect.anything());
    expect(
      await screen.findByRole('button', { name: /switch context, current: personal giving/i }),
    ).toBeInTheDocument();
  });

  it('falls back to the base table for an own org the projection does not serve yet', async () => {
    h.profile = {
      user_type: 'donor',
      workspaceAccess: { accessState: 'active_member', nonprofitId: 'np-8' },
    };
    h.list.mockImplementation((table: string) =>
      Promise.resolve(
        table === 'nonprofits'
          ? { data: [{ id: 'np-8', name: 'Pending Org' }], error: null }
          : { data: [], error: null },
      ),
    );

    renderAt('/giving');

    await waitFor(() =>
      expect(h.list).toHaveBeenCalledWith(
        'nonprofits',
        { id: 'np-8' },
        { select: 'id, name', limit: 1 },
      ),
    );
    expect(h.list.mock.calls[0]?.[0]).toBe('nonprofits_public');
  });

  it('keeps live donor Phil dark unless feature:donor_phil_live is granted on profile', () => {
    const { unmount } = renderAt('/giving');
    expect(screen.queryByTestId('phil-donor-live-chat')).toBeNull();
    unmount();

    h.profile = { user_type: 'donor', capabilities: ['feature:donor_phil_live'] };
    renderAt('/giving');
    expect(screen.getByTestId('phil-donor-live-chat')).toBeInTheDocument();
  });
});
