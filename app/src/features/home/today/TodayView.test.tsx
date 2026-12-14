import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { i18n } from '@/i18n';
import { UNITED_STATES_FACTS } from '@lib/jurisdictionFacts';
import { TodayView } from './TodayView';
import type { TodayFactsModel } from './todayModel';

const ledgerState = vi.hoisted(() => ({
  needsApproval: [] as Array<{
    id: string;
    title: string;
    description: string;
    workspaceTabId: string;
    raw?: unknown;
  }>,
  loading: false,
  error: false,
  refetch: vi.fn(),
}));
const listActivityMock = vi.fn();

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/agent-tasks', () => ({
  useAgentTaskLedger: () => ({
    records: ledgerState.needsApproval,
    needsApproval: ledgerState.needsApproval,
    running: [],
    recent: [],
    loading: ledgerState.loading,
    error: ledgerState.error,
    refetch: ledgerState.refetch,
  }),
  workspaceLabelForTab: (tabId: string) => (tabId === 'grants' ? 'Grants' : 'Phil'),
  TasksSurface: () => null,
}));
vi.mock('@features/flags', () => ({
  FlagActionTrigger: () => null,
  FlagSheet: () => null,
}));
vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: {
    home: '#b58d3d',
    programs: '#2d6a4f',
    financials: '#1d4ed8',
    grants: '#7c3aed',
    verification: '#b45309',
  },
  PhilIslandDock: () => null,
}));
vi.mock('@api', () => ({
  orgActivityApi: {
    listOrgActivity: (...args: unknown[]) => listActivityMock(...args),
  },
}));

const facts: TodayFactsModel = {
  programCount: 2,
  totalProgramCount: 3,
  campaignCount: 1,
  openGrantsCount: 4,
  draftGrantsCount: 1,
  donationsConnected: true,
  donationsTotalLabel: '$42,500',
  giftsThisWeekCount: 7,
  obligationsDue30dCount: 2,
  jurisdiction: UNITED_STATES_FACTS,
};

function renderView(setActiveTab = vi.fn(), viewerCanApprove = true): void {
  render(
    <TodayView
      nonprofit={{ id: 'org-1', name: 'Harbor Light' }}
      user={{ id: 'user-1' }}
      setActiveTab={setActiveTab}
      firstName="Dishant"
      formattedDate="MONDAY, JULY 20"
      facts={facts}
      viewerCanApprove={viewerCanApprove}
    />,
  );
}

beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage('en');
  ledgerState.needsApproval = [];
  ledgerState.loading = false;
  ledgerState.error = false;
  listActivityMock.mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
});

describe('TodayView (Reshape W1 Home)', () => {
  it('renders only the three Home sections and eliminates the right agent rail, widgets, and bottom bar', async () => {
    renderView();

    expect(screen.getByTestId('today-needs-you')).toBeInTheDocument();
    expect(screen.getByTestId('today-facts-row')).toBeInTheDocument();
    expect(screen.getByTestId('today-since-last-looked')).toBeInTheDocument();

    expect(screen.queryByTestId('agent-rail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('today-widgets-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('today-phil-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-island-dock')).not.toBeInTheDocument();

    expect(await screen.findByTestId('today-needs-you-empty')).toHaveTextContent(
      'No approvals waiting on you right now.',
    );
    expect(await screen.findByTestId('today-since-empty')).toHaveTextContent(
      'No recent agent activity recorded yet.',
    );
  });

  it('renders Needs you approval cards with Asked by text chip and routes Read and approve to the domain workspace', () => {
    const setActiveTab = vi.fn();
    ledgerState.needsApproval = [
      {
        id: 'run-1',
        title: 'Submit LOI to Wallace Foundation',
        description: 'Asked by text from Dishant. Deadline tomorrow.',
        workspaceTabId: 'grants',
        raw: { channel: 'imessage' },
      },
    ];

    renderView(setActiveTab);

    expect(screen.getByText(/Submit LOI to Wallace Foundation/)).toBeInTheDocument();
    expect(screen.getByTestId('today-asked-by-text-chip')).toHaveTextContent('Asked by text');

    fireEvent.click(screen.getByRole('button', { name: 'Read and approve' }));
    expect(setActiveTab).toHaveBeenCalledWith('grants');
  });

  describe('Needs you domain and fallback approval routing (D-2026-12-09b)', () => {
    it('routes a general phil record to home:phil instead of a removed chats workspace', () => {
      const setActiveTab = vi.fn();
      ledgerState.needsApproval = [
        {
          id: 'run-phil',
          title: 'General Phil draft',
          description: 'Phil drafted an action. Ready for your review.',
          workspaceTabId: 'phil',
        },
      ];

      renderView(setActiveTab);

      expect(screen.queryByTestId('today-asked-by-text-chip')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Read and approve' }));
      expect(setActiveTab).toHaveBeenCalledWith('home:phil');
    });

    it('routes the non-primary Review button to its domain workspace', () => {
      const setActiveTab = vi.fn();
      ledgerState.needsApproval = [
        {
          id: 'run-1',
          title: 'First approval',
          description: 'Primary item.',
          workspaceTabId: 'grants',
        },
        {
          id: 'run-2',
          title: 'Second approval',
          description: 'Secondary item.',
          workspaceTabId: 'financials',
        },
      ];

      renderView(setActiveTab);

      fireEvent.click(screen.getByRole('button', { name: 'Review' }));
      expect(setActiveTab).toHaveBeenCalledWith('financials');
    });
  });

  it('renders Live now with four tiles, denominators, and routes clicks to workspace tabs', () => {
    const setActiveTab = vi.fn();
    renderView(setActiveTab);

    expect(screen.getByTestId('today-fact-programs')).toHaveTextContent('of 3 live');
    expect(screen.getByTestId('today-fact-donations')).toHaveTextContent(
      'gifts this week, connected',
    );
    expect(screen.getByTestId('today-fact-grants')).toHaveTextContent('open · 1 drafted');
    expect(screen.getByTestId('today-fact-obligations')).toHaveTextContent('due in 30 days');

    fireEvent.click(screen.getByTestId('today-fact-grants'));
    expect(setActiveTab).toHaveBeenCalledWith('grants');
  });

  it('renders Since you last looked with Phil / Phil on iMessage tags and retryable error states', async () => {
    ledgerState.error = true;
    listActivityMock.mockResolvedValueOnce({
      data: {
        rows: [
          {
            id: 'act-1',
            source: 'governance',
            actionName: 'phil.logged_obligation_receipt',
            capabilityKey: 'imessage_turn',
            targetType: 'grant_obligation',
            targetId: 'ob-1',
            status: 'completed',
            actor: null,
            isAgent: true,
            occurredAt: '2026-07-20T08:30:00Z',
          },
        ],
        nextCursor: null,
      },
      error: null,
    });

    renderView();

    expect(screen.getByTestId('today-needs-you-error')).toHaveTextContent(
      'Could not load items waiting on your approval.',
    );
    expect(await screen.findByText('Phil on iMessage')).toBeInTheDocument();
    expect(screen.getByText(/logged obligation receipt/)).toBeInTheDocument();
  });
});
