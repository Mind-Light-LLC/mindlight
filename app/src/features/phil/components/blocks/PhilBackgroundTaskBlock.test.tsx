import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilAgentTask, PhilNotifyPrefs } from '@api';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';

const flag = vi.hoisted(() => ({ on: true }));
const startMock = vi.hoisted(() => vi.fn());
const getTaskMock = vi.hoisted(() => vi.fn());
const requestStopMock = vi.hoisted(() => vi.fn());
const getPrefsMock = vi.hoisted(() => vi.fn());

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId: string | null) =>
    key === 'agent_tasks' && Boolean(orgId) && flag.on,
}));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceDataOptional: () => ({ nonprofit: { id: 'np-1' } }),
}));
vi.mock('@api/domains/agentTaskStart', () => ({ startAgentTask: startMock }));
vi.mock('@lib/realtime', () => ({
  openRealtimeChannel: () => null,
  closeRealtimeChannel: () => undefined,
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  agentTasksApi: { get: getTaskMock, requestStop: requestStopMock, list: vi.fn() },
  philNotificationsApi: { getPrefs: getPrefsMock },
}));

import { PhilBackgroundTaskBlock } from './PhilBackgroundTaskBlock';
import { NOTIFY_SETTINGS_PATH, proposalKey } from './backgroundTask/backgroundTaskModel';
import { readStartedTask, rememberStartedTask } from './backgroundTask/backgroundTaskSupport';

const BLOCK: PhilV3BackgroundTaskBlock = {
  kind: 'background_task',
  title: 'Draft three grant reports',
  taskKind: 'grant_reports',
  steps: ['Read the awards', 'Draft each report', 'Queue review'],
  estimatedMinutes: 20,
  notifyChannels: ['inbox', 'sms'],
  instructions: 'Use the Q3 numbers.',
};

const PREFS: PhilNotifyPrefs = {
  inboxEnabled: true,
  smsEnabled: true,
  emailEnabled: false,
  quietStartMinute: 0,
  quietEndMinute: 0,
  timezone: 'America/Los_Angeles',
  dailyCap: 5,
};

function task(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  return {
    id: 't-1',
    threadId: null,
    title: BLOCK.title,
    kind: 'grant_reports',
    status: 'running',
    stepsTotal: 3,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox', 'sms'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: '2026-12-09T18:00:00.000Z',
    finishedAt: null,
    createdAt: '2026-12-09T18:00:00.000Z',
    updatedAt: '2026-12-09T18:05:00.000Z',
    ...over,
  };
}

function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.search}`}</span>;
}

function renderBlock(block: PhilV3BackgroundTaskBlock = BLOCK) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PhilBackgroundTaskBlock block={block} />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PhilBackgroundTaskBlock', () => {
  beforeEach(() => {
    flag.on = true;
    window.localStorage.clear();
    startMock.mockReset();
    getTaskMock.mockReset();
    requestStopMock.mockReset();
    getPrefsMock.mockReset();
    getPrefsMock.mockResolvedValue({ data: PREFS, error: null });
  });

  it('renders nothing and reads nothing when agent_tasks is off', () => {
    flag.on = false;
    renderBlock();
    expect(screen.queryByTestId('phil-block-background-task')).toBeNull();
    expect(getPrefsMock).not.toHaveBeenCalled();
    expect(startMock).not.toHaveBeenCalled();
  });

  it('shows the plan with only the channels the person turned on', async () => {
    renderBlock();
    const card = screen.getByTestId('phil-block-background-task');
    expect(card).toHaveAttribute('data-state', 'proposed');
    expect(card).toHaveTextContent('Draft three grant reports');
    expect(card).toHaveTextContent('About 20 min · 3 steps');
    expect(card).toHaveTextContent('Draft each report');
    expect(screen.getByRole('button', { name: '✓ Inbox' })).toBeDisabled();

    const text = await screen.findByRole('button', { name: '✓ Text' });
    expect(text).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /Email/ })).toBeNull();
    expect(card).toHaveTextContent('Email is off for you.');

    fireEvent.click(screen.getByRole('button', { name: 'Turn on in Settings' }));
    expect(screen.getByTestId('where')).toHaveTextContent(NOTIFY_SETTINGS_PATH);
  });

  it('starts the task with the chosen channels, then shows live progress', async () => {
    startMock.mockResolvedValue({ taskId: 't-1', error: null });
    getTaskMock.mockResolvedValue({ data: task(), error: null });
    renderBlock();
    await screen.findByRole('button', { name: '✓ Text' });

    fireEvent.click(screen.getByTestId('phil-block-background-task-start'));
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
    expect(startMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        title: 'Draft three grant reports',
        kind: 'grant_reports',
        steps: ['Read the awards', 'Draft each report', 'Queue review'],
        notify: ['inbox', 'sms'],
        clientKey: proposalKey(BLOCK),
      }),
    );

    const status = await screen.findByTestId('phil-block-background-task-status');
    expect(status).toHaveTextContent('Running');
    expect(getTaskMock).toHaveBeenCalledWith('t-1');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    const card = screen.getByTestId('phil-block-background-task');
    expect(card).toHaveTextContent('1 of 3 steps');
    expect(card).toHaveTextContent('Alert: Inbox, Text');
    expect(readStartedTask(proposalKey(BLOCK))).toBe('t-1');
  });

  it('keeps the plan and says why when the start is refused', async () => {
    startMock.mockResolvedValue({
      taskId: null,
      error: 'Background tasks are not turned on for this organization yet.',
    });
    renderBlock();
    fireEvent.click(screen.getByTestId('phil-block-background-task-start'));
    expect(await screen.findByRole('alert')).toHaveTextContent('not turned on');
    expect(screen.getByTestId('phil-block-background-task')).toHaveAttribute(
      'data-state',
      'proposed',
    );
  });

  it('comes back as progress after a reload and asks a running task to stop', async () => {
    rememberStartedTask(proposalKey(BLOCK), 't-1');
    let row = task();
    getTaskMock.mockImplementation(async () => ({ data: row, error: null }));
    requestStopMock.mockImplementation(async () => {
      // The browser may write only `stop_requested_at`; the next read returns it.
      row = task({ stopRequestedAt: '2026-12-09T18:06:00.000Z' });
      return { error: null };
    });
    renderBlock();

    fireEvent.click(await screen.findByTestId('phil-block-background-task-stop'));
    await waitFor(() => expect(requestStopMock).toHaveBeenCalledWith('t-1'));
    expect(await screen.findByText('Stopping after this step')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-background-task-stop')).toBeNull();
    expect(startMock).not.toHaveBeenCalled();
  });

  it('offers the result when the task is done', async () => {
    getTaskMock.mockResolvedValue({
      data: task({
        status: 'done',
        stepsDone: 3,
        finishedAt: '2026-12-09T18:20:00.000Z',
        resultSummary: 'Three reports drafted.',
        needsReviewCount: 2,
      }),
      error: null,
    });
    renderBlock({ ...BLOCK, taskId: 't-1' });

    const open = await screen.findByTestId('phil-block-background-task-open');
    expect(open).toHaveTextContent('View result');
    const card = screen.getByTestId('phil-block-background-task');
    expect(card).toHaveTextContent('All 3 steps done');
    expect(card).toHaveTextContent('2 changes wait for your review.');
    expect(screen.queryByTestId('phil-block-background-task-stop')).toBeNull();

    fireEvent.click(open);
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard?task=t-1');
  });
});
