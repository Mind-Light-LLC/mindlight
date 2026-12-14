import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

const mocks = vi.hoisted(() => ({
  ledger: {} as Record<string, unknown>,
  workspace: {} as Record<string, unknown>,
  data: {} as Record<string, unknown>,
  listAgentJobs: vi.fn(),
  listOrgTranscripts: vi.fn(),
  listConversations: vi.fn(),
  getAgentAccess: vi.fn(),
  listPhilApiKeys: vi.fn(),
  getPhilGuardrails: vi.fn(),
  updatePhilGuardrails: vi.fn(),
  cancelPhilJob: vi.fn(),
  listRecentHeartbeat: vi.fn(),
}));

vi.mock('@api', () => ({
  agentTaskFeed: { listAgentJobs: mocks.listAgentJobs },
  philTranscriptsApi: { listOrgTranscripts: mocks.listOrgTranscripts },
  loopHeartbeatApi: { listRecent: mocks.listRecentHeartbeat },
  intelligenceApi: {
    getAgentAccess: mocks.getAgentAccess,
    listPhilApiKeys: mocks.listPhilApiKeys,
    getPhilGuardrails: mocks.getPhilGuardrails,
    updatePhilGuardrails: mocks.updatePhilGuardrails,
    cancelPhilJob: mocks.cancelPhilJob,
    listConversations: mocks.listConversations,
  },
}));
vi.mock('@features/agent-tasks', () => ({
  useAgentTaskLedger: () => mocks.ledger,
  workspaceLabelForTab: (tab: string) => (tab === 'donors' ? 'Donors' : 'Phil'),
}));
vi.mock('@features/phil', () => ({
  PhilView: () => <div data-testid="phil-conversation" />,
  workspaceAccentVars: () => ({}),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => mocks.workspace }));
vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceData: () => mocks.data }));

import { PhilTabBody } from './index';
import { resolveInitialPhilCard } from './PhilPage';

const waitingItem = (n: number, over: Record<string, unknown> = {}) => ({
  id: `work_item:w${n}`,
  source: 'work_item',
  sourceRowId: `w${n}`,
  title: `Thank-you texts ${n}`,
  workspaceTabId: 'donors',
  createdAt: '2026-12-11T13:52:00Z',
  updatedAt: '2026-12-11T13:52:00Z',
  proposer: null,
  ...over,
});

const setDashboardTab = vi.fn();
const refetch = vi.fn();

function renderTab(routeTabId: string, url = '/dashboard') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
  return render(<PhilTabBody routeTabId={routeTabId} />, { wrapper: wrap });
}

async function openPage(routeTabId = 'phil:overview', url?: string) {
  const view = renderTab(routeTabId, url);
  await screen.findByTestId('phil-page');
  await screen.findByRole('heading', { level: 1, name: 'Phil' });
  return view;
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const turn = (n: number, over: Record<string, unknown> = {}) => ({
  id: `turn-${n}`,
  createdAt: minutesAgo(n),
  userId: 'u-2',
  question: `What changed on grant ${n}?`,
  answer: `Grant ${n} moved to review.`,
  skill: null,
  model: null,
  status: 'completed',
  channel: 'web',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.workspace = {
    philManagePage: true,
    isAdminOrFounder: true,
    setDashboardTab,
    meetsTierRequirement: () => true,
  };
  mocks.data = {
    nonprofit: { id: 'np-1' },
    user: { id: 'u-1' },
    team: [
      {
        profile_id: 'u-1',
        status: 'active',
        role: 'staff',
        operator_role: 'admin',
        full_name: 'Maya Lin',
      },
      {
        profile_id: 'u-2',
        status: 'active',
        role: 'staff',
        operator_role: 'member',
        full_name: 'Rosa Tran',
      },
    ],
  };
  mocks.listOrgTranscripts.mockResolvedValue({ data: [], error: null });
  mocks.listConversations.mockResolvedValue({
    data: [
      {
        id: 'conv-1',
        title: 'Alameda Q4 report draft',
        updated_at: minutesAgo(8),
        messages: [{ role: 'assistant', content: 'Drafted 3-page report citing FY25 audit.' }],
      },
    ],
    error: null,
  });
  mocks.listRecentHeartbeat.mockResolvedValue({ data: { rows: [], total: 0 }, error: null });
  mocks.getAgentAccess.mockResolvedValue({
    data: { enabled: true, updatedAt: null, updatedBy: null },
    error: null,
  });
  mocks.listPhilApiKeys.mockResolvedValue({
    data: { keys: [{ revoked_at: null }, { revoked_at: '2026-11-01T00:00:00Z' }] },
    error: null,
  });
  mocks.getPhilGuardrails.mockResolvedValue({
    data: {
      paused: false,
      pauseReason: null,
      pausedBy: null,
      pausedAt: null,
      autoEnabled: false,
      autoMaxAmountCents: 0,
      allowExternalSendAuto: false,
      updatedAt: '2026-12-11T13:00:00Z',
    },
    error: null,
  });
  mocks.updatePhilGuardrails.mockResolvedValue({
    data: {
      paused: true,
      pauseReason: 'Audit freeze',
      pausedBy: 'u-1',
      pausedAt: '2026-12-11T14:00:00Z',
      autoEnabled: false,
      autoMaxAmountCents: 0,
      allowExternalSendAuto: false,
      updatedAt: '2026-12-11T14:00:00Z',
    },
    error: null,
  });
  mocks.cancelPhilJob.mockResolvedValue({
    data: { ok: true, jobId: 'j1', actorId: null, status: 'cancelled', updatedAt: null },
    error: null,
  });
  mocks.ledger = {
    loading: false,
    error: false,
    refetch,
    needsApproval: [1, 2, 3, 4]
      .map((n) => waitingItem(n))
      .concat([
        waitingItem(5, { proposer: { kind: 'mcp_key', keyId: 'k', keyName: 'Funder bot' } }),
      ]),
    running: [{ id: 'job:j1', source: 'job', sourceRowId: 'j1', title: 'Board packet' }],
  };
  mocks.listAgentJobs.mockResolvedValue({
    data: [{ id: 'j1', status: 'processing', started_at: null, progress: { done: 3, total: 5 } }],
    error: null,
  });
});

afterEach(() => {
  resetOverlayRuntime();
});

describe('PhilTabBody', () => {
  it('routes all phil routes to PhilPage when enabled, and falls back to conversation without the capability', async () => {
    renderTab('phil');
    expect(await screen.findByTestId('phil-page')).toBeTruthy();
    expect(screen.queryByTestId('phil-conversation')).toBeNull();
    mocks.workspace = { philManagePage: false };
    renderTab('phil');
    renderTab('phil:overview');
    expect(screen.getAllByTestId('phil-conversation')).toHaveLength(2);
    expect(screen.queryAllByTestId('phil-page')).toHaveLength(1);
  });
});

describe('PhilPage Action Cards', () => {
  it('maps legacy phil:overview:<pill> deep links to the matching card key', () => {
    expect(resolveInitialPhilCard('phil:overview')).toBeNull();
    expect(resolveInitialPhilCard('phil:overview:access')).toBe('connections');
    expect(resolveInitialPhilCard('phil:overview:activity')).toBe('activity');
    expect(resolveInitialPhilCard('phil:overview:guardrails')).toBe('guardrails');
    expect(resolveInitialPhilCard('phil:overview', '?tab=phil:overview:guardrails')).toBe(
      'guardrails',
    );
  });

  it('renders titled Phil header, Connections, Guardrails, admin Activity, and Your chats with live Operating indicator', async () => {
    mocks.listOrgTranscripts.mockResolvedValue({ data: [turn(2)], error: null });
    await openPage();

    expect(screen.getByTestId('phil-page')).toHaveAttribute('data-titled-gold-page', 'true');
    expect(screen.getByTestId('phil-page-brief').textContent).toContain(
      '5 approvals are waiting. Phil is working on 1 thing right now.',
    );
    expect(screen.getByTestId('phil-page-status').textContent).toBe('Working on 1 thing');

    expect(screen.getByRole('heading', { name: 'Connections' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Guardrails' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your chats' })).toBeInTheDocument();

    expect(await screen.findByText('Operating · 3 of 5')).toBeInTheDocument();
    expect(screen.getByText('Alameda Q4 report draft')).toBeInTheDocument();
  });

  it('scopes non-admin member Activity to Your activity (own chats + shared admin updates, hiding other members)', async () => {
    mocks.workspace = {
      philManagePage: true,
      isAdminOrFounder: false,
      setDashboardTab,
      meetsTierRequirement: () => true,
    };
    mocks.data = {
      nonprofit: { id: 'np-1' },
      user: { id: 'u-2' },
      team: [
        {
          profile_id: 'u-1',
          status: 'active',
          role: 'staff',
          operator_role: 'admin',
          full_name: 'Maya Lin',
        },
        {
          profile_id: 'u-2',
          status: 'active',
          role: 'staff',
          operator_role: 'member',
          full_name: 'Rosa Tran',
        },
      ],
    };
    await openPage();

    expect(screen.getByRole('heading', { name: 'Your activity' })).toBeInTheDocument();
    expect(await screen.findByText(/You: Alameda Q4 report draft/)).toBeInTheDocument();
    expect(mocks.listOrgTranscripts).not.toHaveBeenCalled();
  });

  it('opens Guardrails, Your chats, and Activity expanded stencils with server-confirmed Pause Phil and job Stop', async () => {
    await openPage('phil:overview:guardrails');
    const guardrailsSurface = within(await screen.findByTestId('expanded-stencil-card'));
    fireEvent.click(await guardrailsSurface.findByRole('button', { name: 'Pause Phil' }));
    fireEvent.click(await guardrailsSurface.findByRole('button', { name: 'Confirm pause' }));
    await waitFor(() => {
      expect(mocks.updatePhilGuardrails).toHaveBeenCalledWith({
        nonprofitId: 'np-1',
        paused: true,
        pauseReason: null,
      });
    });
    expect(await screen.findByTestId('phil-page-status')).toHaveTextContent('Paused');

    fireEvent.click(guardrailsSurface.getByRole('button', { name: 'Collapse Guardrails' }));

    fireEvent.click(screen.getByRole('button', { name: 'Open Your chats' }));
    const chatsSurface = within(await screen.findByTestId('expanded-stencil-card'));
    fireEvent.click(await chatsSurface.findByRole('button', { name: 'Stop job' }));
    fireEvent.click(await chatsSurface.findByRole('button', { name: 'Confirm stop' }));
    await waitFor(() => {
      expect(mocks.cancelPhilJob).toHaveBeenCalledWith({ nonprofitId: 'np-1', jobId: 'j1' });
    });

    fireEvent.click(chatsSurface.getByRole('button', { name: 'Collapse Your chats' }));

    fireEvent.click(screen.getByRole('button', { name: 'Open Activity' }));
    const activitySurface = within(await screen.findByTestId('expanded-stencil-card'));
    fireEvent.click(activitySurface.getByRole('button', { name: 'Review waiting' }));
    expect(setDashboardTab).toHaveBeenCalledWith('donors');
  });
});
