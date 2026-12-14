import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';

const env = vi.hoisted(() => ({
  nonprofitId: 'np-1' as string,
  showPremiumModuleExplainer: false,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: env.nonprofitId, name: 'Test Org', plan_type: 'free' },
    team: [],
  }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    isDemoMode: false,
    isFree: false,
    showPremiumModuleExplainer: env.showPremiumModuleExplainer,
  }),
}));
vi.mock('@components/ui/ModuleAccessPrompt', () => ({
  default: () => <div data-testid="module-access-prompt" />,
}));
vi.mock('./grid/CampaignsCardPage', () => ({
  default: ({ routeTabId }: { routeTabId?: string | null }) => (
    <div data-testid="campaigns-card-page">{routeTabId ?? ''}</div>
  ),
}));

import CampaignsView, { CAMPAIGN_TAB_GROUPS } from './CampaignsView';

function renderCampaigns(
  url = '/',
  props: { embeddedSubsection?: string | null; routeTabId?: string | null } = {
    routeTabId: 'campaigns',
  },
) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CampaignsView setActiveTab={vi.fn()} {...props} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  env.nonprofitId = 'np-1';
  env.showPremiumModuleExplainer = false;
});

describe('CampaignsView direct card page routing', () => {
  it('defines one Campaigns group with overview only', () => {
    expect(CAMPAIGN_TAB_GROUPS).toHaveLength(1);
    expect(CAMPAIGN_TAB_GROUPS[0].id).toBe('campaigns');
    expect(CAMPAIGN_TAB_GROUPS[0].children.map((c) => c.id)).toEqual(['overview']);
  });

  it('mounts CampaignsCardPage directly and forwards routeTabId', async () => {
    renderCampaigns('/?tab=campaigns:timeline', { routeTabId: 'campaigns:timeline' });
    expect(await screen.findByTestId('campaigns-card-page')).toHaveTextContent(
      'campaigns:timeline',
    );
  });

  it('maps embeddedSubsection into a campaigns card routeTabId', async () => {
    renderCampaigns('/?tab=programs:quiet-phase', {
      routeTabId: 'programs:quiet-phase',
      embeddedSubsection: 'quiet-phase',
    });
    expect(await screen.findByTestId('campaigns-card-page')).toHaveTextContent(
      'campaigns:quiet-phase',
    );
  });

  it('shows loading status for unclaimed-user-dashboard', () => {
    env.nonprofitId = 'unclaimed-user-dashboard';
    renderCampaigns();
    expect(screen.getByRole('status', { name: 'Loading Campaigns' })).toBeInTheDocument();
  });

  it('shows ModuleAccessPrompt when showPremiumModuleExplainer is active', () => {
    env.showPremiumModuleExplainer = true;
    renderCampaigns();
    expect(screen.getByTestId('module-access-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('campaigns-card-page')).toBeNull();
  });
});
