import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listForTab = vi.hoisted(() => vi.fn());
const listForPage = vi.hoisted(() => vi.fn());
const setLevel = vi.hoisted(() => vi.fn());
const install = vi.hoisted(() => vi.fn());
const installOnPage = vi.hoisted(() => vi.fn());
const remove = vi.hoisted(() => vi.fn());
const listForWorkspace = vi.hoisted(() => vi.fn());
const latestForInstalls = vi.hoisted(() => vi.fn());
const monthlyCountedUnits = vi.hoisted(() => vi.fn());
const listPages = vi.hoisted(() => vi.fn());
const createPage = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const defaultRunNow = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  api: { supabase: { functions: { invoke: vi.fn() } } },
  widgetLayoutApi: { listForTab, listForPage, setLevel, install, installOnPage, remove },
  widgetLibraryApi: { listForWorkspace },
  workspacePageApi: {
    list: listPages,
    create: createPage,
    rename: vi.fn(),
    pin: vi.fn(),
    archive: vi.fn(),
  },
  widgetCreationApi: { create: vi.fn() },
  widgetProgramBindingApi: { bind: vi.fn() },
  taskRunsApi: { latestForInstalls, monthlyCountedUnits },
  taskRunNowApi: { runNow: defaultRunNow },
}));
vi.mock('@features/phil', () => ({
  accentForTab: () => '#22c55e',
  navTargetForCitation: () => 'financials',
}));
vi.mock('@features/program-surfaces', () => ({
  resolveProgramSurfaceModule: () => () => <div data-testid="surface-part" />,
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));
vi.mock('@lib/dashboardNavigation', () => ({ dispatchDashboardTabNavigation: vi.fn() }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkflowWorkPanel } from './WorkflowWorkPanel';
import { WorkspaceWidgets, type RunNowOutcome } from './WorkspaceWidgets';

const taskInstall = {
  id: 'i-1',
  nonprofitId: 'org-1',
  templateId: 'tpl-1',
  pinnedVersion: 1,
  tab: 'financials',
  position: 0,
  level: 'suggest',
  enabled: true,
  kept: false,
  schedule: null,
  parentInstallId: null,
  addedBy: null,
  name: 'Flag restricted funds near their date',
  templateAuthorNonprofitId: 'org-1',
  kind: 'task',
  descriptor: null,
};

const mount = (
  workspace: string,
  runNow?: (id: string) => Promise<RunNowOutcome>,
  planType?: string | null,
) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WorkspaceWidgets
        workspace={workspace}
        nonprofitId="org-1"
        planType={planType}
        runNow={runNow}
      />
    </QueryClientProvider>,
  );

describe('WorkspaceWidgets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    monthlyCountedUnits.mockResolvedValue({ data: 0, error: null });
    listForWorkspace.mockResolvedValue({ data: { templates: [], truncated: false }, error: null });
    listPages.mockResolvedValue({ data: [], error: null });
  });

  it('renders nothing when nonprofitId is empty', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <WorkspaceWidgets workspace="financials" nonprofitId="" />
      </QueryClientProvider>,
    );
    expect(container.innerHTML).toBe('');
    expect(listForTab).not.toHaveBeenCalled();
    expect(monthlyCountedUnits).not.toHaveBeenCalled();
  });

  it('draws the Grants overview shell and grid for all organizations including Free', async () => {
    listForTab.mockResolvedValue({ data: [], error: null });
    mount('grants', undefined, 'free');
    expect(await screen.findByTestId('workspace-page-shell')).toBeTruthy();
    expect(await screen.findByText('No widgets on Grants yet')).toBeTruthy();
    expect(listForTab).toHaveBeenCalledWith('org-1', 'grants');
  });

  it('reads the finances layout on the default Overview page', async () => {
    listForTab.mockResolvedValue({ data: [], error: null });
    mount('financials');
    expect(await screen.findByText('No widgets on Finances yet')).toBeTruthy();
    expect(listForTab).toHaveBeenCalledWith('org-1', 'financials');
  });

  it('switches to a saved workspace page and loads that page layout', async () => {
    listForTab.mockResolvedValue({ data: [], error: null });
    listForPage.mockResolvedValue({ data: [taskInstall], error: null });
    latestForInstalls.mockResolvedValue({ data: {}, error: null });
    listPages.mockResolvedValue({
      data: [{ id: 'page-board', title: 'Board packet', pinned: true }],
      error: null,
    });
    mount('financials');
    const pageTab = await screen.findByRole('tab', { name: /Board packet/i });
    fireEvent.click(pageTab);
    await waitFor(() =>
      expect(listForPage).toHaveBeenCalledWith('org-1', 'financials', 'page-board'),
    );
    expect(await screen.findByText('Flag restricted funds near their date')).toBeTruthy();
  });

  it('reads the library only when opened and adds a usable setup', async () => {
    listForTab.mockResolvedValue({ data: [], error: null });
    listForWorkspace.mockResolvedValue({
      data: {
        templates: [
          {
            id: 'tpl-new',
            name: 'Report checklist',
            summary: 'Check report evidence.',
            kind: 'task',
            source: 'team',
            installable: true,
            reviewStatus: 'draft',
          },
        ],
        truncated: false,
      },
      error: null,
    });
    install.mockResolvedValue({ data: { ...taskInstall, id: 'i-new' }, error: null });
    mount('financials');
    expect(await screen.findByRole('button', { name: 'Add widget' })).toBeTruthy();
    expect(listForWorkspace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    expect(await screen.findByRole('button', { name: 'Add Report checklist' })).toBeTruthy();
    expect(listForWorkspace).toHaveBeenCalledWith('org-1', 'financials');
    fireEvent.click(screen.getByRole('button', { name: 'Add Report checklist' }));
    await waitFor(() => expect(install).toHaveBeenCalledWith('org-1', 'tpl-new', 'financials'));
    expect(toast.success).toHaveBeenCalledWith('Widget added to this page.');
  });

  it('confirms removal and retires the install', async () => {
    listForTab.mockResolvedValue({ data: [taskInstall], error: null });
    latestForInstalls.mockResolvedValue({ data: {}, error: null });
    remove.mockResolvedValue({ data: taskInstall, error: null });
    mount('financials');
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Remove Flag restricted funds near their date',
      }),
    );
    expect(screen.getByRole('dialog', { name: 'Remove widget?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove widget' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('i-1'));
    expect(toast.success).toHaveBeenCalledWith('Widget removed from this page.');
  });

  describe('Run now', () => {
    beforeEach(() => {
      listForTab.mockResolvedValue({ data: [taskInstall], error: null });
      latestForInstalls.mockResolvedValue({ data: {}, error: null });
    });

    it('starts the task and says so', async () => {
      const runNow = vi.fn().mockResolvedValue({ error: null });
      mount('financials', runNow);
      fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('Phil is running this task now.'),
      );
      expect(runNow).toHaveBeenCalledWith('i-1');
    });

    it('blocks 4-unit large tasks on Free and Plus plans', async () => {
      listForTab.mockResolvedValue({
        data: [
          {
            ...taskInstall,
            descriptor: {
              version: 1,
              kind: 'task',
              tab: 'financials',
              title: 'Large board audit',
              summary: 'Deep multi-fund audit.',
              trigger: { schedule: '0 9 * * 1' },
              defaultLevel: 'suggest',
              units: 4,
              reads: ['financial_transactions.amount'],
              actions: ['flag_variance'],
              forbids: [],
            },
          },
        ],
        error: null,
      });
      const runNow = vi.fn().mockResolvedValue({ error: null });
      mount('financials', runNow, 'free');
      fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Large 4-unit tasks require the Pro plan. Your Free plan runs simple 1-unit tasks.',
        ),
      );
      expect(runNow).not.toHaveBeenCalled();
    });

    it('names the reason when the runner refuses', async () => {
      const runNow = vi.fn().mockResolvedValue({ error: 'allowance used up' });
      mount('financials', runNow);
      fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Phil could not start this task: allowance used up',
        ),
      );
    });

    it('uses the task-run-now call when no runNow is passed', async () => {
      defaultRunNow.mockResolvedValue({ error: null });
      mount('financials');
      fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
      await waitFor(() => expect(defaultRunNow).toHaveBeenCalledWith('i-1'));
    });

    it('says nothing ran when the request throws', async () => {
      const runNow = vi.fn().mockRejectedValue(new Error('network'));
      mount('financials', runNow);
      fireEvent.click(await screen.findByRole('button', { name: 'Run now' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Phil could not start this task. Nothing was run.',
        ),
      );
    });
  });

  describe('Level control and plan tier regulation', () => {
    beforeEach(() => {
      listForTab.mockResolvedValue({ data: [taskInstall], error: null });
      latestForInstalls.mockResolvedValue({ data: {}, error: null });
      monthlyCountedUnits.mockResolvedValue({ data: 6, error: null });
    });

    it('writes the new level through widgetLayoutApi.setLevel when allowed by plan tier', async () => {
      setLevel.mockResolvedValue({ data: { ...taskInstall, level: 'approve' }, error: null });
      mount('financials', undefined, 'plus');
      fireEvent.click(await screen.findByRole('radio', { name: 'Approve' }));
      await waitFor(() => expect(setLevel).toHaveBeenCalledWith('i-1', 'approve'));
      expect(toast.success).toHaveBeenCalledWith('Phil now runs this task at Approve.');
    });

    it('keeps Free plan at Suggest and explains the upgrade path when Approve is clicked', async () => {
      mount('financials', undefined, 'free');
      fireEvent.click(await screen.findByRole('radio', { name: 'Approve' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Phil cannot use Approve on the Free plan. Upgrade to unlock higher autonomy.',
        ),
      );
      expect(setLevel).not.toHaveBeenCalled();
    });

    it('reports the reason when widgetLayoutApi.setLevel refuses', async () => {
      setLevel.mockResolvedValue({
        data: null,
        error: { message: 'Only an admin can choose Auto.' },
      });
      mount('financials', undefined, 'pro');
      fireEvent.click(await screen.findByRole('radio', { name: 'Auto' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Phil could not change the level: Only an admin can choose Auto.',
        ),
      );
    });

    it('renders the plan allowance readout when includedUnits and planName are passed', async () => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <WorkspaceWidgets
            workspace="financials"
            nonprofitId="org-1"
            includedUnits={15}
            planName="Plus"
          />
        </QueryClientProvider>,
      );
      expect(
        await screen.findByText('9 of 15 tasks left this month on Plus · tools are free'),
      ).toBeTruthy();
    });
  });

  it('opens WorkflowWorkPanel in a centered Modal dialog instead of a side drawer', () => {
    const onClose = vi.fn();
    render(
      <WorkflowWorkPanel
        title="Reconcile monthly bank feed"
        workspaceLabel="Finances"
        accent="#22c55e"
        onClose={onClose}
      >
        <p>Workflow action body</p>
      </WorkflowWorkPanel>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Reconcile monthly bank feed' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByTestId('workspace-workflow-panel')).toBeInTheDocument();
    expect(screen.getByText('Workflow action body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
