import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WorkspaceAccessPendingPage from './WorkspaceAccessPendingPage';

const h = vi.hoisted(() => ({
  profile: null as Record<string, unknown> | null,
  getJoiningOrganization: vi.fn(),
  fetchProfile: vi.fn(),
  latestReceipt: vi.fn(),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: h.profile, fetchProfile: h.fetchProfile }),
}));

vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));

vi.mock('@api', () => ({
  nonprofitIntakeApi: { getJoiningOrganization: h.getJoiningOrganization },
  onboardingRecoveryApi: { latestReceipt: h.latestReceipt },
}));

vi.mock('./WorkspaceQuote', () => ({ default: () => <div>quote</div> }));

const renderPage = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/access-pending', state }]}>
      <Routes>
        <Route path="/access-pending" element={<WorkspaceAccessPendingPage />} />
        <Route path="/" element={<div>home</div>} />
        <Route path="/login" element={<div>login</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('WorkspaceAccessPendingPage', () => {
  beforeEach(() => {
    h.profile = null;
    h.getJoiningOrganization.mockReset();
    h.fetchProfile.mockReset();
    h.fetchProfile.mockResolvedValue(h.profile);
    h.latestReceipt.mockReset();
    h.latestReceipt.mockResolvedValue({ data: null, error: null });
    h.getJoiningOrganization.mockResolvedValue({
      data: { id: 'np-1', name: 'Helping Hands', logo_url: 'https://cdn.test/logo.png' },
      error: null,
    });
  });

  it('recognizes the org with name and logo from the claim handoff', async () => {
    renderPage({ nonprofitId: 'np-1', nonprofitName: 'Helping Hands', logoUrl: null });

    expect(await screen.findByRole('heading', { name: 'Helping Hands' })).toBeInTheDocument();
    expect(screen.getByText("You're almost in")).toBeInTheDocument();
    expect(screen.getByText(/Your admin will add you to the workspace soon/i)).toBeInTheDocument();
    expect(await screen.findByAltText('Helping Hands logo')).toBeInTheDocument();
  });

  it('falls back to a generic label and does not fetch when no org is known', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'your organization' })).toBeInTheDocument();
    expect(h.getJoiningOrganization).not.toHaveBeenCalled();
  });

  it('uses no em dashes in its copy', async () => {
    renderPage({ nonprofitId: 'np-1', nonprofitName: 'Helping Hands', logoUrl: null });

    await screen.findByRole('heading', { name: 'Helping Hands' });
    expect(document.body.textContent ?? '').not.toContain('—');
  });

  it('stops presenting a pending state when an administrator denies access', async () => {
    h.latestReceipt.mockResolvedValue({
      data: {
        id: 'receipt-1',
        decision: 'rejected',
        reviewer_display_name: 'Casey Admin',
        decided_at: '2026-09-06T20:00:00Z',
      },
      error: null,
    });
    renderPage({ nonprofitId: 'np-1', nonprofitName: 'Helping Hands' });

    expect(await screen.findByText('Access was not approved')).toBeInTheDocument();
    expect(
      screen.getByText(/Contact them if you need a different access level/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Casey Admin recorded this decision/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check access' })).not.toBeInTheDocument();
  });
});
