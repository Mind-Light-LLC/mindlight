import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilAgentTask } from '@api';

const streamChatMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: streamChatMock,
}));

// Server tasks (`agent_tasks`): off unless a test turns the flag on for a workspace.
const serverTasks = vi.hoisted(() => ({ org: '', flag: false, list: vi.fn() }));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceDataOptional: () => (serverTasks.org ? { nonprofit: { id: serverTasks.org } } : null),
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId: string | null) =>
    key === 'agent_tasks' && Boolean(orgId) && serverTasks.flag,
}));
vi.mock('@lib/realtime', () => ({
  openRealtimeChannel: () => null,
  closeRealtimeChannel: () => undefined,
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  agentTasksApi: { list: serverTasks.list, get: vi.fn(), requestStop: vi.fn() },
}));

import { BackgroundActionsPill, type BackgroundActionsPillProps } from './BackgroundActionsPill';
import { TRAY_ROWS_MAX, trayTasks } from './BackgroundTasksTray';
import { dispatchWorkspaceBackgroundAction } from '../hooks/useBackgroundActionRunner';
import { WorkspacePhilSignalsProvider } from '../contexts/WorkspacePhilSignalsContext';

function renderPill(props: Partial<BackgroundActionsPillProps> = {}) {
  const setActiveTab = props.setActiveTab ?? vi.fn();
  render(
    <WorkspacePhilSignalsProvider nonprofitId="np-1">
      <BackgroundActionsPill setActiveTab={setActiveTab} />
    </WorkspacePhilSignalsProvider>,
  );
  return { setActiveTab };
}

describe('BackgroundActionsPill', () => {
  beforeEach(() => {
    streamChatMock.mockReset();
    window.sessionStorage.clear();
    serverTasks.org = '';
    serverTasks.flag = false;
  });

  it('renders nothing when there are no active or finished background actions', () => {
    renderPill();
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
  });

  it('renders live running count and step label, then transitions to Action staged with 1-click Review on Board', async () => {
    let resolveFirst!: (val: Record<string, unknown>) => void;
    let resolveSecond!: (val: Record<string, unknown>) => void;
    let firstProgress!: (frame: { type: string; payload: Record<string, unknown> }) => void;

    streamChatMock
      .mockImplementationOnce(
        (_params: Record<string, unknown>, opts: { onProgressFrame?: typeof firstProgress }) => {
          firstProgress = opts.onProgressFrame!;
          return new Promise<Record<string, unknown>>((resolve) => {
            resolveFirst = resolve;
          });
        },
      )
      .mockImplementationOnce(
        () =>
          new Promise<Record<string, unknown>>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const { setActiveTab } = renderPill();

    act(() => {
      dispatchWorkspaceBackgroundAction({
        id: 'run-1',
        nonprofitId: 'np-1',
        title: 'Stewardship note',
        prompt: 'Draft stewardship note',
      });
    });

    await waitFor(() => expect(streamChatMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('background-actions-pill')).toHaveTextContent(
      '1 action running · Reading workspace records...',
    );

    act(() => {
      firstProgress({
        type: 'tool_start',
        payload: { toolName: 'create_work_item' },
      });
    });
    expect(screen.getByTestId('background-actions-pill')).toHaveTextContent(
      '1 action running · Staging for approval...',
    );

    act(() => {
      dispatchWorkspaceBackgroundAction({
        id: 'run-2',
        nonprofitId: 'np-1',
        title: 'Board packet',
        prompt: 'Prepare board packet',
      });
    });
    await waitFor(() => expect(streamChatMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('background-actions-pill')).toHaveTextContent('2 actions running');

    act(() => {
      resolveFirst({ status: 'completed', message: { text: 'Staged note.' } });
      resolveSecond({ status: 'completed', message: { text: 'Staged packet.' } });
    });

    await waitFor(() =>
      expect(screen.getByTestId('background-actions-pill')).toHaveTextContent(
        '2 actions staged · Review on Board',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Review on Board' }));
    expect(setActiveTab).toHaveBeenCalledWith('team:board');
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
  });

  it('shows singular Action staged · Review on Board and supports custom navigation tab or dismiss', async () => {
    streamChatMock.mockResolvedValueOnce({
      status: 'completed',
      message: { text: 'Ready for review.' },
    });
    const { setActiveTab } = renderPill();

    act(() => {
      dispatchWorkspaceBackgroundAction({
        id: 'single-1',
        nonprofitId: 'np-1',
        title: 'Grant report draft',
        prompt: 'Stage grant report draft',
        onStagedNavigateTab: 'team:board',
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId('background-actions-pill')).toHaveTextContent(
        'Action staged · Review on Board',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Review on Board' }));
    expect(setActiveTab).toHaveBeenCalledWith('team:board');
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
  });

  it('renders failure state when a background action fails and clears on dismiss', async () => {
    streamChatMock.mockRejectedValueOnce(new Error('Service unavailable'));
    renderPill();

    act(() => {
      dispatchWorkspaceBackgroundAction({
        id: 'fail-1',
        nonprofitId: 'np-1',
        title: 'Export packet',
        prompt: 'Stage packet',
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId('background-actions-pill')).toHaveTextContent(
        'Action failed · Service unavailable',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss background action status' }));
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
  });

  it('lets the user dismiss an active running indicator without crashing when the stream finishes', async () => {
    let resolveRun!: (val: Record<string, unknown>) => void;
    streamChatMock.mockImplementationOnce(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          resolveRun = resolve;
        }),
    );
    renderPill();

    act(() => {
      dispatchWorkspaceBackgroundAction({
        id: 'dismiss-active',
        nonprofitId: 'np-1',
        title: 'Long report',
        prompt: 'Build long report',
      });
    });
    await waitFor(() => expect(streamChatMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('background-actions-pill')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss background action status' }));
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();

    await act(async () => {
      resolveRun({ status: 'completed', message: { text: 'Done' } });
      await Promise.resolve();
    });
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
  });
});

function serverTask(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  const now = new Date().toISOString();
  return {
    id: 't-1',
    threadId: null,
    title: 'Draft three grant reports',
    kind: 'grant_reports',
    status: 'running',
    stepsTotal: 3,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    ...over,
  };
}

function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.search}`}</span>;
}

function renderWithServer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <WorkspacePhilSignalsProvider nonprofitId="np-1">
          <BackgroundActionsPill setActiveTab={vi.fn()} />
        </WorkspacePhilSignalsProvider>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('BackgroundActionsPill server task tray', () => {
  beforeEach(() => {
    window.localStorage.clear();
    serverTasks.org = 'np-1';
    serverTasks.flag = true;
    serverTasks.list.mockReset();
  });

  it('renders nothing and reads nothing while agent_tasks is off', () => {
    serverTasks.flag = false;
    renderWithServer();
    expect(screen.queryByTestId('background-status-anchor')).toBeNull();
    expect(serverTasks.list).not.toHaveBeenCalled();
  });

  it('lists server tasks with no run in this tab, so a reload still shows them', async () => {
    serverTasks.list.mockResolvedValue({
      data: [
        serverTask(),
        serverTask({ id: 't-2', title: 'Clean donor list', status: 'done', stepsDone: 3 }),
      ],
      error: null,
    });
    renderWithServer();
    const tray = await screen.findByTestId('background-tasks-tray');
    expect(screen.queryByTestId('background-actions-pill')).toBeNull();
    expect(tray).toHaveTextContent('Draft three grant reports');
    expect(tray).toHaveTextContent('1 of 3 steps');
    expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open task' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard?task=t-2');
    await waitFor(() => expect(tray).not.toHaveTextContent('Clean donor list'));
    expect(window.localStorage.getItem('ml-agent-task-tray-dismissed')).toContain('t-2');
  });

  it('dismisses a finished row and caps the list', async () => {
    serverTasks.list.mockResolvedValue({
      data: [
        serverTask({ id: 'd-1', title: 'Finished one', status: 'stopped' }),
        ...['a', 'b', 'c', 'd'].map((id) => serverTask({ id, title: `Task ${id}` })),
      ],
      error: null,
    });
    renderWithServer();
    const tray = await screen.findByTestId('background-tasks-tray');
    expect(screen.getAllByRole('listitem')).toHaveLength(TRAY_ROWS_MAX);
    expect(tray).toHaveTextContent('2 more running or finished');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Finished one' }));
    await waitFor(() => expect(tray).not.toHaveTextContent('Finished one'));
    expect(tray).toHaveTextContent('1 more running or finished');
  });

  it('keeps running tasks and hides finished ones after a day', () => {
    const now = new Date('2026-12-09T18:00:00.000Z');
    const old = serverTask({ id: 'old', status: 'done', finishedAt: '2026-12-08T17:00:00.000Z' });
    const fresh = serverTask({ id: 'new', status: 'failed', finishedAt: '2026-12-09T17:00:00Z' });
    const running = serverTask({ id: 'run', updatedAt: '2026-12-01T00:00:00.000Z' });
    expect(trayTasks([old, fresh, running], [], now).map((t) => t.id)).toEqual(['new', 'run']);
    expect(trayTasks([fresh], ['new'], now)).toEqual([]);
  });
});
