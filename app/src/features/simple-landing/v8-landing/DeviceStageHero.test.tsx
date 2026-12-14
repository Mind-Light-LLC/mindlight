import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeviceStageHero } from './DeviceStageHero';
import { resolveGetStartedDestination } from './getStartedDestination';
import { getStakeholderWorkspaceProfile } from './stakeholderWorkspacesData';

vi.mock('./EmbeddedActualWorkspace', () => ({
  EmbeddedActualWorkspace: ({
    stakeholderRole,
    activeIdx,
  }: {
    stakeholderRole?: string;
    activeIdx: number;
  }) => (
    <div
      data-testid="mock-embedded-workspace"
      data-stakeholder-role={stakeholderRole}
      data-room-idx={activeIdx}
    >
      Mind Light Workspace
    </div>
  ),
}));

describe('DeviceStageHero', () => {
  it('renders Get started CTA, all six stakeholder cards including Corporate & Beneficiaries, and switches between workspace and iPhone views', async () => {
    render(
      <MemoryRouter>
        <DeviceStageHero reducedMotion />
      </MemoryRouter>,
    );

    await act(async () => {
      await vi.dynamicImportSettled();
    });

    expect(screen.getByTestId('hero-service-title')).toHaveTextContent('Donor Management.');
    expect(screen.getByRole('button', { name: /Get started/i })).toBeInTheDocument();

    for (const label of [
      /Charities/i,
      /Board Members/i,
      /Foundations/i,
      /Corporate/i,
      /Donors & Volunteers/i,
      /Beneficiaries/i,
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }

    // No separate iMessage / Apple Wallet switcher tabs exist
    expect(screen.queryByRole('tab', { name: 'Apple Wallet' })).toBeNull();

    // Beneficiaries renders the iPhone with an inline Apple Wallet pass inside iMessage
    fireEvent.click(screen.getByRole('button', { name: /Beneficiaries/i }));
    expect(screen.getByTestId('hero-gold-phone-stage')).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByTestId('hero-gold-phone-stage')).getByTestId('inline-wallet-pass'),
    );
    expect(
      within(screen.getByTestId('hero-gold-phone-stage')).getByTestId('iphone-wallet-view'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('OAK STREET SERVICES').length).toBeGreaterThan(0);

    // Switching to Foundations shows the desktop workspace without an iPhone Apple Wallet pass
    fireEvent.click(screen.getByRole('button', { name: /Foundations/i }));
    expect(screen.getByTestId('mock-embedded-workspace')).toHaveAttribute(
      'data-stakeholder-role',
      'foundations',
    );
    expect(screen.queryByTestId('inline-wallet-pass')).toBeNull();
    expect(screen.queryByTestId('iphone-wallet-view')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Corporate/i }));
    expect(screen.getByTestId('mock-embedded-workspace')).toHaveAttribute(
      'data-stakeholder-role',
      'corporate',
    );
    expect(screen.queryByTestId('inline-wallet-pass')).toBeNull();
  });

  it('builds valid V8 card definitions for every stakeholder workspace without throwing', () => {
    for (const role of [
      'board',
      'foundations',
      'corporate',
      'donors_volunteers',
      'beneficiaries',
    ] as const) {
      const profile = getStakeholderWorkspaceProfile(role);
      expect(profile.railItems.length).toBeGreaterThanOrEqual(4);
      expect(profile.rooms[0].modules.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('routes Get started to Choose Your Role on /create-account when signed out and directly into the workspace when signed in', () => {
    expect(resolveGetStartedDestination({ userId: null, selectedRole: null })).toBe(
      '/create-account?type=nonprofit',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'board' })).toBe(
      '/create-account?type=board',
    );
    expect(
      resolveGetStartedDestination({
        userId: 'user-1',
        profile: {
          user_type: 'nonprofit_admin',
          nonprofit_id: 'org-42',
          workspaceAccess: { accessState: 'active_admin', nonprofitId: 'org-42' },
        },
      }),
    ).toBe('/dashboard/org-42');
    expect(
      resolveGetStartedDestination({
        userId: 'user-2',
        profile: { user_type: 'donor', account_intent: 'funder' },
      }),
    ).toBe('/funder');

    function LocationProbe(): JSX.Element {
      const loc = useLocation();
      return <div data-testid="nav-dest">{`${loc.pathname}${loc.search}`}</div>;
    }

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DeviceStageHero reducedMotion />} />
          <Route path="/create-account" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Foundations/i }));
    fireEvent.click(screen.getByRole('button', { name: /Get started/i }));
    expect(screen.getByTestId('nav-dest')).toHaveTextContent('/create-account?type=foundation');
  });
});
