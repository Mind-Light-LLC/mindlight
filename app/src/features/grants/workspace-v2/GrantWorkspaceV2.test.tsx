import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router';
import type { PortfolioData } from './hooks/usePortfolioData';
const mockData = vi.fn<(nonprofitId?: string | null) => PortfolioData>();
const orgState = vi.hoisted(() => ({
  nonprofit: { id: 'np-1', name: 'Test Org', plan_type: 'free' } as {
    id?: string | null;
    name?: string | null;
    plan_type?: string | null;
  } | null,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: orgState.nonprofit,
    user: { id: 'u-1' },
    profile: { user_type: 'nonprofit_admin' },
    canManageOrganizationSettings: true,
  }),
}));
vi.mock('./hooks/usePortfolioData', () => ({
  usePortfolioData: (id?: string | null) => mockData(id),
}));
vi.mock('../hooks/useAllGrantMilestones', () => ({
  usePrefetchAllGrantMilestones: vi.fn(),
}));
vi.mock('./grant', () => ({
  GrantScreen: ({
    applicationId,
    onBack,
    stage,
    onStageChange,
  }: {
    applicationId: string;
    onBack: () => void;
    stage?: string;
    onStageChange?: (stage: string) => void;
  }) => (
    <div data-testid="grant-screen" data-stage={stage ?? ''}>
      Grant {applicationId}
      <button onClick={onBack}>Back</button>
      <button onClick={() => onStageChange?.('audit')}>Go to audit</button>
    </div>
  ),
}));
vi.mock('../grid/V8GrantsCardPage', () => ({
  V8GrantsCardPage: (p: { nonprofitId: string; routeTabId?: string | null }) => (
    <div
      data-testid="v8-grants-card-page"
      data-org={p.nonprofitId}
      data-route={p.routeTabId ?? ''}
    />
  ),
}));
import GrantWorkspaceV2 from './GrantWorkspaceV2';
const NONPROFIT = { id: 'np-1', name: 'Test Nonprofit' };
function UrlProbe() {
  const [params] = useSearchParams();
  const navigationType = useNavigationType();
  return (
    <>
      <div data-testid="tab">{params.get('tab') ?? ''}</div>
      <div data-testid="navigation-type">{navigationType}</div>
    </>
  );
}
function renderWs(ui: React.ReactElement, url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      {ui}
    </MemoryRouter>,
  );
}
function baseData(overrides: Partial<PortfolioData> = {}): PortfolioData {
  return {
    applications: [{ id: 'app1' }] as PortfolioData['applications'],
    roster: [],
    memberTasks: [],
    loading: false,
    error: null,
    applicationsError: null,
    rosterError: null,
    refetch: vi.fn(),
    ...overrides,
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  orgState.nonprofit = { id: 'np-1', name: 'Test Org', plan_type: 'free' };
  mockData.mockReturnValue(baseData());
});
describe('GrantWorkspaceV2 unconditional v8 card cutover', () => {
  it('mounts V8GrantsCardPage without the legacy WorkspaceChromeHeader or GroupedTabNav', () => {
    const { container } = renderWs(<GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants" />);
    const cards = screen.getByTestId('v8-grants-card-page');
    expect(cards).toHaveAttribute('data-org', 'np-1');
    expect(cards).toHaveAttribute('data-route', 'grants');
    expect(screen.queryByTestId('grants-card-page')).toBeNull();
    expect(screen.queryByTestId('grants-widget-grid')).toBeNull();
    expect(screen.queryByTestId('portfolio-screen')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Overview' })).toBeNull();
    expect(container.querySelector('[data-dashboard-warm-paper="true"]')).not.toBeNull();
    expect(mockData).toHaveBeenLastCalledWith(null);
  });
  it('renders a calm skeleton when nonprofit id is missing or unclaimed-user-dashboard', () => {
    orgState.nonprofit = { id: 'unclaimed-user-dashboard', name: 'Boot' };
    const { rerender } = renderWs(<GrantWorkspaceV2 routeTabId="grants" />);
    expect(screen.getByLabelText('Loading Grants cards')).toBeInTheDocument();
    expect(screen.queryByTestId('v8-grants-card-page')).toBeNull();
    rerender(
      <MemoryRouter initialEntries={['/']}>
        <UrlProbe />
        <GrantWorkspaceV2 nonprofit={{ id: null }} routeTabId="grants" />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Loading Grants cards')).toBeInTheDocument();
  });
  it.each([
    'grants:library',
    'grants:awards',
    'grants:applications',
    'grants:playbooks',
    'grants:discover',
    'grants:approvals',
    'grants:audit',
  ])('forwards %s to V8GrantsCardPage instead of opening GrantScreen', (routeTabId) => {
    renderWs(<GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId={routeTabId} />);
    expect(screen.getByTestId('v8-grants-card-page')).toHaveAttribute('data-route', routeTabId);
    expect(screen.queryByTestId('grant-screen')).toBeNull();
  });
});
describe('GrantWorkspaceV2 application GrantScreen and stage in the URL', () => {
  it('hydrates the selection from a grants:<applicationId> deep link and returns to V8GrantsCardPage on Back', () => {
    renderWs(<GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app1" />, '/?tab=grants');
    expect(screen.getByTestId('grant-screen')).toHaveTextContent('Grant app1');
    expect(screen.queryByTestId('v8-grants-card-page')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Overview' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('v8-grants-card-page')).toHaveAttribute('data-org', 'np-1');
    expect(screen.getByTestId('v8-grants-card-page')).toHaveAttribute('data-route', 'grants');
    expect(screen.getByTestId('tab')).toHaveTextContent('grants');
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE');
  });
  it('shows a skeleton while a deep-linked application or organization is still loading', () => {
    mockData.mockReturnValue(baseData({ loading: true, applications: [] }));
    const { unmount } = renderWs(
      <GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app1" />,
    );
    expect(screen.getByTestId('grant-open-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('grant-screen')).toBeNull();
    unmount();
    mockData.mockReturnValue(baseData());
    renderWs(
      <GrantWorkspaceV2 nonprofit={{ id: 'unclaimed-user-dashboard' }} routeTabId="grants:app1" />,
    );
    expect(screen.getByTestId('grant-open-skeleton')).toBeInTheDocument();
  });
  it('renders the unified grant screen not-found path for an unknown selection', () => {
    renderWs(<GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:missing" />);
    expect(screen.getByTestId('grant-screen')).toHaveTextContent('Grant missing');
  });
  it('opens on the stage a ?tab=grants:<id>:<stage> bookmark names', () => {
    renderWs(
      <GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app1:audit" />,
      '/?tab=grants:app1:audit',
    );
    expect(screen.getByTestId('grant-screen')).toHaveTextContent('Grant app1');
    expect(screen.getByTestId('grant-screen')).toHaveAttribute('data-stage', 'audit');
  });
  it('lands a grants:<id>:<stage> route on its stage and writes stage changes via REPLACE', () => {
    renderWs(<GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app1:export" />);
    expect(screen.getByTestId('grant-screen')).toHaveAttribute('data-stage', 'export');
    expect(screen.getByTestId('tab')).toHaveTextContent('grants:app1:export');
    fireEvent.click(screen.getByRole('button', { name: 'Go to audit' }));
    expect(screen.getByTestId('grant-screen')).toHaveAttribute('data-stage', 'audit');
    expect(screen.getByTestId('tab')).toHaveTextContent('grants:app1:audit');
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE');
  });
  it('follows dynamic routeTabId transitions without leaking stage across applications', () => {
    const { rerender } = renderWs(
      <GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app1" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go to audit' }));
    expect(screen.getByTestId('grant-screen')).toHaveAttribute('data-stage', 'audit');
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants:library']}>
        <UrlProbe />
        <GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:library" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('v8-grants-card-page')).toHaveAttribute(
      'data-route',
      'grants:library',
    );
    rerender(
      <MemoryRouter initialEntries={['/?tab=grants:library']}>
        <UrlProbe />
        <GrantWorkspaceV2 nonprofit={NONPROFIT} routeTabId="grants:app2" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('grant-screen')).toHaveAttribute('data-stage', 'answers');
  });
});
