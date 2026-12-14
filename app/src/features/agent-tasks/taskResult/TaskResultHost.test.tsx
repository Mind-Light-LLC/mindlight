import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PhilWorkItemRow } from '@api';
import type { PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import { TaskResultHost } from './TaskResultHost';

/**
 * Cell C5: `/dashboard?task=<id>` opens one background task. Pinned here: the link opens it,
 * steps render in order, approve and reject go through the governed work-item path, the flag
 * gates everything, and a task that is not the viewer's shows nothing of the task and never
 * reads the org's staged work items.
 */

const TASK_ID = '0b7c2c1e-5a3f-4d8e-9a51-2f6b8d1c4e7a';
const ORG = 'np-1';

const mocks = vi.hoisted(() => ({
  getDetail: vi.fn(),
  listWorkItems: vi.fn(),
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
  flagOn: { value: true },
}));

vi.mock('@api/domains/agentTasksDetail', () => ({
  agentTaskDetailApi: { getDetail: mocks.getDetail, listWorkItems: mocks.listWorkItems },
}));
vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: mocks.executeWorkItem,
    rejectWorkItem: mocks.rejectWorkItem,
    canExecuteWorkItemDraft: () => true,
  },
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId: string | null) =>
    key === 'agent_tasks' && Boolean(orgId) && mocks.flagOn.value,
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: true }),
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));

function detail(over: Partial<PhilAgentTaskDetail> = {}): PhilAgentTaskDetail {
  return {
    id: TASK_ID,
    threadId: null,
    title: 'Build the Volunteers workspace',
    kind: 'workspace_build',
    status: 'done',
    stepsTotal: 2,
    stepsDone: 2,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: 'Your Volunteers workspace is ready. One row needs you.',
    needsReviewCount: 1,
    stopRequestedAt: null,
    startedAt: '2026-12-09T17:42:00.000Z',
    finishedAt: '2026-12-09T17:47:00.000Z',
    createdAt: '2026-12-09T17:41:30.000Z',
    updatedAt: '2026-12-09T17:47:00.000Z',
    instructions: 'Create the Volunteers workspace and pull in 3 years of shift sheets.',
    steps: [
      { index: 0, summary: 'Created the Volunteers workspace.' },
      { index: 1, summary: 'Imported 1,840 shifts from the shift sheets.' },
    ],
    workItemIds: ['wi-1'],
    endReason: null,
    ...over,
  };
}

function workItem(over: Partial<PhilWorkItemRow> = {}): PhilWorkItemRow {
  return {
    approval_route: { origin: `agent:${TASK_ID}` },
    approved_at: null,
    approved_by: null,
    assigned_to: null,
    assistant_key: 'phil',
    capability_key: 'volunteer-merge',
    conversation_id: null,
    created_at: '2026-12-09T17:46:00.000Z',
    decided_out_of_route: false,
    decided_out_of_route_reason: null,
    decision_observed_clock: null,
    description: 'Ana Ruiz appears twice. Merge them?',
    draft_action: {},
    entity_version: 3,
    escalation_at: null,
    executed_at: null,
    id: 'wi-1',
    nonprofit_id: ORG,
    observed_clock: null,
    priority: 'normal',
    rejected_at: null,
    requested_by: null,
    resolution_note: null,
    status: 'pending_approval',
    task_id: null,
    title: 'Merge Ana Ruiz',
    trace: {},
    updated_at: '2026-12-09T17:46:00.000Z',
    ...over,
  } as PhilWorkItemRow;
}

function renderHost(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(<TaskResultHost nonprofitId={ORG} userId="user-1" />, { wrapper: wrap });
}

function goTo(search: string): void {
  window.history.replaceState(null, '', `/dashboard${search}`);
}

beforeEach(() => {
  mocks.flagOn.value = true;
  mocks.getDetail.mockReset().mockResolvedValue({ data: detail(), error: null });
  mocks.listWorkItems.mockReset().mockResolvedValue({ data: [workItem()], error: null });
  mocks.executeWorkItem.mockReset().mockResolvedValue({ success: true, data: null, message: '' });
  mocks.rejectWorkItem.mockReset().mockResolvedValue({ data: {}, error: null });
  goTo(`?tab=home&task=${TASK_ID}`);
});

afterEach(() => {
  cleanup();
  goTo('');
});

describe('TaskResultHost', () => {
  it('opens the task named in the URL with its title, Done chip, ask and summary', async () => {
    renderHost();
    expect(await screen.findByText('Task · Build the Volunteers workspace')).toBeTruthy();
    expect(screen.getByLabelText('Status: Done')).toBeTruthy();
    expect(screen.getByText(/pull in 3 years of shift sheets/)).toBeTruthy();
    expect(screen.getByText(/Volunteers workspace is ready/)).toBeTruthy();
    expect(screen.getByText(/^Phil · started .+ · finished .+ · ran 5 min$/)).toBeTruthy();
    expect(mocks.getDetail).toHaveBeenCalledWith(TASK_ID);
    await waitFor(() => expect(mocks.listWorkItems).toHaveBeenCalledWith(ORG, TASK_ID));
  });

  it('renders every recorded step in order', async () => {
    renderHost();
    const steps = await screen.findAllByTestId('task-step');
    expect(steps.map((s) => s.textContent)).toEqual([
      '1Step 1: Created the Volunteers workspace.',
      '2Step 2: Imported 1,840 shifts from the shift sheets.',
    ]);
  });

  it('approves a staged change through the governed work-item path', async () => {
    renderHost();
    const item = await screen.findByTestId('task-review-item');
    expect(item.textContent).toContain('Merge Ana Ruiz');
    fireEvent.click(screen.getByRole('button', { name: /Approve/ }));
    await waitFor(() =>
      expect(mocks.executeWorkItem).toHaveBeenCalledWith('wi-1', {
        userId: 'user-1',
        observedClock: null,
      }),
    );
    expect(await screen.findByText('Approved and ran "Merge Ana Ruiz".')).toBeTruthy();
    expect(mocks.rejectWorkItem).not.toHaveBeenCalled();
  });

  it('rejects a staged change with its version so a stale screen cannot decide it', async () => {
    renderHost();
    await screen.findByTestId('task-review-item');
    fireEvent.click(screen.getByRole('button', { name: /Reject/ }));
    await waitFor(() =>
      expect(mocks.rejectWorkItem).toHaveBeenCalledWith('wi-1', {
        note: 'Rejected from the background task result.',
        expectedEntityVersion: 3,
      }),
    );
    expect(mocks.executeWorkItem).not.toHaveBeenCalled();
  });

  it('lists approved changes under what the task created', async () => {
    mocks.listWorkItems.mockResolvedValue({
      data: [workItem({ status: 'executed', executed_at: '2026-12-09T18:00:00.000Z' })],
      error: null,
    });
    renderHost();
    expect((await screen.findByTestId('task-created-item')).textContent).toContain(
      'Merge Ana Ruiz',
    );
    expect(screen.getByTestId('task-needs-empty')).toBeTruthy();
  });

  it('renders nothing and reads nothing when the agent_tasks flag is off', async () => {
    mocks.flagOn.value = false;
    renderHost();
    await Promise.resolve();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.getDetail).not.toHaveBeenCalled();
    expect(mocks.listWorkItems).not.toHaveBeenCalled();
  });

  it('renders nothing without a task in the URL, or with a malformed one', async () => {
    goTo('?tab=home');
    renderHost();
    goTo('?task=not-a-task');
    renderHost();
    await Promise.resolve();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.getDetail).not.toHaveBeenCalled();
  });

  it('shows nothing of a task that is not the viewer and never reads its work items', async () => {
    mocks.getDetail.mockResolvedValue({ data: null, error: null });
    renderHost();
    expect(await screen.findByTestId('task-result-missing')).toBeTruthy();
    expect(screen.queryByText(/Volunteers/)).toBeNull();
    expect(screen.queryByTestId('task-review-item')).toBeNull();
    expect(screen.queryByLabelText('Ask Phil about this task')).toBeNull();
    expect(mocks.listWorkItems).not.toHaveBeenCalled();
  });

  it('opens a running task in the same view with its live state', async () => {
    mocks.getDetail.mockResolvedValue({
      data: detail({
        status: 'running',
        stepsTotal: 6,
        stepsDone: 3,
        finishedAt: null,
        resultSummary: null,
        steps: [],
      }),
      error: null,
    });
    mocks.listWorkItems.mockResolvedValue({ data: [], error: null });
    renderHost();
    expect(await screen.findByLabelText('Status: Running')).toBeTruthy();
    expect(screen.getByTestId('task-steps-empty').textContent).toContain('3 of 6 steps done');
    expect(await screen.findByTestId('task-needs-empty')).toBeTruthy();
  });

  it('says why a stopped task ended', async () => {
    mocks.getDetail.mockResolvedValue({
      data: detail({ status: 'stopped', endReason: 'stopped', stepsDone: 1 }),
      error: null,
    });
    renderHost();
    expect(await screen.findByLabelText('Status: Stopped')).toBeTruthy();
    expect(screen.getByText(/You asked Phil to stop/)).toBeTruthy();
  });

  it('asks Phil about the task, then closes and clears the link', async () => {
    const seen: Array<Record<string, unknown>> = [];
    const listener = (e: Event) => seen.push((e as CustomEvent<Record<string, unknown>>).detail);
    window.addEventListener('open-phil', listener);
    renderHost();
    const input = await screen.findByLabelText('Ask Phil about this task');
    fireEvent.change(input, { target: { value: 'Who still needs a shift?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send to Phil' }));
    window.removeEventListener('open-phil', listener);
    expect(seen).toHaveLength(1);
    expect(seen[0].submitImmediately).toBe(true);
    expect(String(seen[0].prompt)).toContain('Who still needs a shift?');
    expect(String(seen[0].prompt)).toContain(`task ${TASK_ID}`);
    expect(window.location.search).toBe('?tab=home');
    await waitFor(() => expect(screen.queryByTestId('task-result-view')).toBeNull());
  });

  it('sends a follow-up chip to Phil', async () => {
    const seen: string[] = [];
    const listener = (e: Event) =>
      seen.push(String((e as CustomEvent<{ prompt: string }>).detail.prompt));
    window.addEventListener('open-phil', listener);
    renderHost();
    fireEvent.click(await screen.findByRole('button', { name: /Walk me through what needs me/ }));
    window.removeEventListener('open-phil', listener);
    expect(seen[0]).toMatch(/^Walk me through what needs me/);
  });
});
