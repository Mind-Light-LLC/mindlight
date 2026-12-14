import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TasksSurface, type TasksSurfaceProps } from './TasksSurface';
import type { AgentTaskLedgerState } from './useAgentTaskLedger';
import type { AgentTaskRecord } from './types';

const h = vi.hoisted(() => ({
  state: null as unknown,
  drafts: [] as unknown[],
}));

vi.mock('./taskDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./taskDrafts')>()),
  useTaskDrafts: () => ({ drafts: h.drafts, loading: false, error: false, refetch: vi.fn() }),
}));

vi.mock('./useAgentTaskLedger', () => ({
  useAgentTaskLedger: () => h.state,
}));

vi.mock('@api', () => ({
  assistantActions: { executeWorkItem: vi.fn(), rejectWorkItem: vi.fn() },
}));

vi.mock('@features/phil', () => ({
  accentForTab: () => '#9B59B6',
}));

const record = (over: Partial<AgentTaskRecord>): AgentTaskRecord => ({
  id: 'work_item:wi-1',
  source: 'work_item',
  sourceRowId: 'wi-1',
  status: 'needs_approval',
  title: 'Submit Acme grant application',
  description: null,
  workspaceTabId: 'grants',
  createdAt: '2026-07-22T10:00:00Z',
  updatedAt: '2026-07-22T10:05:00Z',
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  canDecide: false,
  entityVersion: null,
  ...over,
});

function setState(over: Partial<AgentTaskLedgerState>): AgentTaskLedgerState {
  h.drafts = [];
  const state: AgentTaskLedgerState = {
    records: [],
    needsApproval: [],
    running: [],
    recent: [],
    loading: false,
    error: false,
    refetch: vi.fn(),
    ...over,
  };
  h.state = state;
  return state;
}

type OptionalSurfaceProps = Partial<
  Pick<
    TasksSurfaceProps,
    'heading' | 'beforeGroups' | 'onAttentionCountChange' | 'focusedWorkItemId'
  >
>;

function renderSurface(props: OptionalSurfaceProps = {}): void {
  render(<TasksSurface nonprofitId="org-1" userId="user-1" viewerCanApprove {...props} />);
}

describe('TasksSurface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setState({});
  });

  it('shows skeletons while loading', () => {
    setState({ loading: true });
    renderSurface();
    expect(screen.getByRole('status', { name: 'Loading tasks' })).toBeInTheDocument();
  });

  it('shows a visible error with retry, never a silent empty', () => {
    const state = setState({ error: true });
    renderSurface();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load tasks.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.refetch).toHaveBeenCalledTimes(1);
  });

  it('says so plainly when there are no tasks', () => {
    renderSurface();
    expect(screen.getByText('No agent tasks yet')).toBeInTheDocument();
    expect(
      screen.getByText('When Phil starts work for your team, every task shows up here.'),
    ).toBeInTheDocument();
  });

  it('renders the groups in order with the active count', () => {
    const pending = record({});
    const running = record({ id: 'job:job-1', sourceRowId: 'job-1', status: 'running' });
    const done = record({
      id: 'work_item:wi-2',
      sourceRowId: 'wi-2',
      status: 'done',
      resolution: 'executed',
      resolvedAt: '2026-07-22T11:00:00Z',
    });
    setState({
      records: [pending, running, done],
      needsApproval: [pending],
      running: [running],
      recent: [done],
    });
    renderSurface();

    const section = screen.getByTestId('tasks-surface');
    const headings = within(section)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Needs your approval', 'Running', 'Recent']);
    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Tasks');
    expect(screen.getByText('2 active')).toBeInTheDocument();
  });

  it('collapses long recent lists behind an honest disclosure', () => {
    const recent = Array.from({ length: 10 }, (_, index) =>
      record({
        id: `work_item:wi-${index}`,
        sourceRowId: `wi-${index}`,
        status: 'done',
        resolution: 'executed',
        title: `Finished task ${index}`,
        resolvedAt: '2026-07-22T11:00:00Z',
      }),
    );
    setState({ records: recent, recent });
    renderSurface();

    expect(screen.getAllByText(/Finished task/)).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Show all recent tasks (10)' }));
    expect(screen.getAllByText(/Finished task/)).toHaveLength(10);
  });

  it('overrides the heading when the merged trail passes one', () => {
    renderSurface({ heading: 'On the trail' });
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('On the trail');
  });

  it('renders beforeGroups above the groups even with zero agent records', () => {
    renderSurface({ beforeGroups: <div data-testid="teammate-slot">From your team</div> });
    // The teammate slot shows alongside the honest agent empty state.
    expect(screen.getByTestId('teammate-slot')).toBeInTheDocument();
    expect(screen.getByText('No agent tasks yet')).toBeInTheDocument();
  });

  it('reports the needs-your-approval count through onAttentionCountChange', () => {
    const onAttentionCountChange = vi.fn();
    const pending = record({});
    const pendingTwo = record({ id: 'work_item:wi-2', sourceRowId: 'wi-2' });
    setState({ records: [pending, pendingTwo], needsApproval: [pending, pendingTwo] });
    renderSurface({ onAttentionCountChange });
    expect(onAttentionCountChange).toHaveBeenLastCalledWith(2);
  });
});

describe('TasksSurface Not now', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('moves a set-aside approval out of the queue for this viewer only, and back', () => {
    const pending = record({ canDecide: true, draftExecutable: true });
    setState({ records: [pending], needsApproval: [pending] });
    const onAttentionCountChange = vi.fn();
    renderSurface({ onAttentionCountChange });
    expect(onAttentionCountChange).toHaveBeenLastCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Not now, set aside for you/ }));

    expect(screen.queryByRole('heading', { name: 'Needs your approval' })).toBeNull();
    expect(onAttentionCountChange).toHaveBeenLastCalledWith(0);
    fireEvent.click(screen.getByRole('button', { name: /Show 1 set aside for you/ }));
    expect(screen.getByRole('heading', { name: 'Set aside for you' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bring back/ }));
    expect(screen.getByRole('heading', { name: 'Needs your approval' })).toBeInTheDocument();
    expect(onAttentionCountChange).toHaveBeenLastCalledWith(1);
  });

  describe('drafts from widget tasks', () => {
    const draft = {
      runId: 'run-1',
      installId: 'inst-1',
      title: 'Flag restricted funds near their date',
      tab: 'financials',
      draft: 'Two restricted funds end within 30 days: the youth fund and the arts fund.',
      finishedAt: '2026-10-11T19:00:00Z',
    };

    beforeEach(() => window.localStorage.clear());

    it('shows a Suggest draft beside the approvals, even with no agent records', () => {
      setState({});
      h.drafts = [draft];
      renderSurface();
      const group = screen.getByRole('list', { name: 'Drafts from your tasks' });
      expect(within(group).getByText(draft.title)).toBeTruthy();
      expect(within(group).getByText(draft.draft)).toBeTruthy();
      expect(screen.queryByText('No agent tasks yet')).toBeNull();
    });

    it('hands the draft to Phil to stage, and runs nothing itself', () => {
      setState({});
      h.drafts = [draft];
      const opened = vi.fn();
      window.addEventListener('open-phil', opened);
      renderSurface();
      fireEvent.click(screen.getByRole('button', { name: `Ask Phil to do this: ${draft.title}` }));
      window.removeEventListener('open-phil', opened);
      expect(opened).toHaveBeenCalledTimes(1);
      const event = opened.mock.calls[0][0] as CustomEvent<{ prompt: string }>;
      expect(event.detail.prompt).toContain(draft.draft);
      expect(event.detail.prompt).toContain('stage anything it would change for my approval');
    });

    it('Not now sets the draft aside for this viewer', () => {
      setState({});
      h.drafts = [draft];
      renderSurface();
      fireEvent.click(
        screen.getByRole('button', { name: `Not now, set aside for you: ${draft.title}` }),
      );
      expect(screen.queryByRole('list', { name: 'Drafts from your tasks' })).toBeNull();
      expect(screen.getByRole('button', { name: /Show 1 set aside for you/ })).toBeTruthy();
    });
  });

  describe('1-tap workItem deep link sheet', () => {
    it('mounts FocusedWorkItemSheet when ?workItem=<id> or focusedWorkItemId is present', () => {
      const pending = record({
        id: 'work_item:550e8400-e29b-41d4-a716-446655440000',
        sourceRowId: '550e8400-e29b-41d4-a716-446655440000',
        canDecide: true,
        draftExecutable: true,
      });
      setState({ records: [pending], needsApproval: [pending] });
      renderSurface({ focusedWorkItemId: '550e8400-e29b-41d4-a716-446655440000' });
      const dialog = screen.getByRole('dialog', { name: 'Review proposed workspace change' });
      expect(within(dialog).getByText('Submit Acme grant application')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /Approve & Run/i })).toBeInTheDocument();
    });
  });
});
