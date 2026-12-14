import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';

const state = vi.hoisted(() => ({
  nonprofitId: 'org-1' as string | null | undefined,
  showPremiumModuleExplainer: false,
  disbursementsFlag: false,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) =>
    key === 'financials.disbursements' ? state.disbursementsFlag : false,
}));

vi.mock('./disbursements', () => ({
  DisbursementsCardPage: ({ nonprofit }: { nonprofit: { id?: string } }) => (
    <div data-testid="disbursements-card-page" data-org={nonprofit.id} />
  ),
}));

vi.mock('./grid/FinanceCardPage', () => ({
  default: ({
    nonprofit,
    routeTabId,
  }: {
    nonprofit: { id?: string };
    routeTabId?: string | null;
  }) => (
    <div data-testid="finance-card-page" data-org={nonprofit.id} data-route={routeTabId ?? ''} />
  ),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: state.nonprofitId === undefined ? null : { id: state.nonprofitId, name: 'Test Org' },
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ showPremiumModuleExplainer: state.showPremiumModuleExplainer }),
}));

vi.mock('@components/ui/ModuleAccessPrompt', () => ({
  default: ({ module, tagline }: { module: string; tagline: string }) => (
    <div data-testid="module-access-prompt" data-module={module} data-tagline={tagline} />
  ),
}));

vi.mock('@lib/financialsPhilContextBridge', () => ({ persistFinancialsPhilSubTab: vi.fn() }));

import { persistFinancialsPhilSubTab } from '@lib/financialsPhilContextBridge';
import FinancialManagement from './FinancialsView';
import { DEFAULT_FINANCIALS_TAB } from './utils/financialsTabGroups';

beforeEach(() => {
  vi.clearAllMocks();
  state.nonprofitId = 'org-1';
  state.showPremiumModuleExplainer = false;
  state.disbursementsFlag = false;
});

afterEach(cleanup);

describe('FinancialsView unconditional v8 card cutover', () => {
  it('mounts FinanceCardPage synchronously on frame 1 without feature flags, sub-tab pills, or widget grid', () => {
    render(<FinancialManagement routeTabId="financials:spending:inbox" />);
    const page = screen.getByTestId('finance-card-page');
    expect(page).toHaveAttribute('data-org', 'org-1');
    expect(page).toHaveAttribute('data-route', 'financials:spending:inbox');
    expect(screen.queryByTestId('finance-widget-grid')).toBeNull();
    expect(screen.queryByTestId('finance-tab')).toBeNull();
    expect(persistFinancialsPhilSubTab).toHaveBeenCalledWith(DEFAULT_FINANCIALS_TAB);
  });

  it('renders a calm SurfaceState loading skeleton while nonprofit id is missing or unclaimed-user-dashboard', () => {
    state.nonprofitId = 'unclaimed-user-dashboard';
    const view = render(<FinancialManagement />);
    expect(screen.getByLabelText('Loading Finances cards')).toBeInTheDocument();
    expect(screen.queryByTestId('finance-card-page')).toBeNull();

    state.nonprofitId = null;
    view.rerender(<FinancialManagement />);
    expect(screen.getByLabelText('Loading Finances cards')).toBeInTheDocument();
    expect(screen.queryByTestId('finance-card-page')).toBeNull();

    state.nonprofitId = undefined;
    view.rerender(<FinancialManagement />);
    expect(screen.getByLabelText('Loading Finances cards')).toBeInTheDocument();
    expect(screen.queryByTestId('finance-card-page')).toBeNull();
  });

  it('renders ModuleAccessPrompt when showPremiumModuleExplainer is active', () => {
    state.showPremiumModuleExplainer = true;
    render(<FinancialManagement />);
    const prompt = screen.getByTestId('module-access-prompt');
    expect(prompt).toHaveAttribute('data-module', WORKSPACE_HEADER_COPY.financials.title);
    expect(prompt).toHaveAttribute('data-tagline', WORKSPACE_HEADER_COPY.financials.subtitle);
    expect(screen.queryByTestId('finance-card-page')).toBeNull();
  });

  it('keeps FinanceCardPage as the default primary view when financials.disbursements is enabled and lets the operator toggle to DisbursementsCardPage', async () => {
    state.disbursementsFlag = true;
    render(<FinancialManagement />);
    expect(screen.getByTestId('finance-card-page')).toHaveAttribute('data-org', 'org-1');
    expect(screen.getByTestId('financials-lens-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('disbursements-card-page')).toBeNull();

    fireEvent.click(screen.getByTestId('financials-lens-disbursements'));
    expect(await screen.findByTestId('disbursements-card-page')).toHaveAttribute(
      'data-org',
      'org-1',
    );
    expect(screen.queryByTestId('finance-card-page')).toBeNull();

    fireEvent.click(screen.getByTestId('financials-lens-operating'));
    expect(screen.getByTestId('finance-card-page')).toHaveAttribute('data-org', 'org-1');
    expect(screen.queryByTestId('disbursements-card-page')).toBeNull();
  });

  it('opens DisbursementsCardPage directly via routeTabId="financials:disbursements" only when financials.disbursements is enabled', async () => {
    render(<FinancialManagement routeTabId="financials:disbursements" />);
    expect(screen.getByTestId('finance-card-page')).toHaveAttribute('data-org', 'org-1');
    expect(screen.queryByTestId('financials-lens-toggle')).toBeNull();
    cleanup();

    state.disbursementsFlag = true;
    render(<FinancialManagement routeTabId="financials:disbursements" />);
    expect(await screen.findByTestId('disbursements-card-page')).toHaveAttribute(
      'data-org',
      'org-1',
    );
    expect(screen.queryByTestId('finance-card-page')).toBeNull();
  });
});
