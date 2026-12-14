import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AgentOrbLayer } from './AgentOrbLayer';
import type { AgentTaskLedgerState } from './useAgentTaskLedger';
import type { AgentTaskRecord } from './types';

const h = vi.hoisted(() => ({
  state: null as unknown,
  reduced: { value: false },
}));

vi.mock('./useAgentTaskLedger', () => ({
  useAgentTaskLedger: () => h.state,
}));

vi.mock('framer-motion', () => ({
  useReducedMotion: () => h.reduced.value,
}));

vi.mock('@features/phil', () => ({
  accentForTab: () => '#9B59B6',
}));

const running = (id: string, title = `Task ${id}`): AgentTaskRecord => ({
  id: `job:${id}`,
  source: 'job',
  sourceRowId: id,
  status: 'running',
  title,
  description: null,
  workspaceTabId: 'grants',
  // Now-relative so the orb freshness window never turns these stale later.
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  updatedAt: new Date(Date.now() - 60_000).toISOString(),
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  canDecide: false,
  entityVersion: null,
});

function setState(records: AgentTaskRecord[]): void {
  const state: AgentTaskLedgerState = {
    records,
    needsApproval: records.filter((r) => r.status === 'needs_approval'),
    running: records.filter((r) => r.status === 'running'),
    recent: records.filter((r) => r.status === 'done' || r.status === 'failed'),
    loading: false,
    error: false,
    refetch: vi.fn(),
  };
  h.state = state;
}

describe('AgentOrbLayer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    h.reduced.value = false;
    setState([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing at all with no active tasks', () => {
    render(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);
    expect(screen.queryByTestId('agent-orb-layer')).not.toBeInTheDocument();
  });

  it('gives no orb to a stale running row while the ledger still lists it', () => {
    setState([
      { ...running('a'), updatedAt: new Date(Date.now() - 40 * 24 * 3_600_000).toISOString() },
    ]);
    render(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);
    expect(screen.queryByTestId('agent-orb-layer')).not.toBeInTheDocument();
  });

  it('renders one orb per running task and announces starts', () => {
    setState([running('a', 'Grant discovery scan'), running('b')]);
    render(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);

    expect(screen.getByTestId('active-agents-label')).toHaveTextContent('Active agents:');
    expect(screen.getByTestId('agent-orb-job:a')).toBeInTheDocument();
    expect(screen.getByTestId('agent-orb-job:b')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Grants task started: Grant discovery scan.',
    );
  });

  it('resolves a finished task with a check treatment, then fades it after the linger', () => {
    setState([running('a', 'Grant discovery scan')]);
    const { rerender } = render(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);

    setState([
      {
        ...running('a', 'Grant discovery scan'),
        status: 'done',
        resolution: 'completed',
        resolvedAt: '2026-07-22T10:10:00Z',
      },
    ]);
    rerender(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);

    expect(screen.getByTestId('agent-orb-job:a')).toHaveAttribute('data-orb-phase', 'done');
    expect(screen.getByRole('status')).toHaveTextContent('Grant discovery scan finished.');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByTestId('agent-orb-job:a')).not.toBeInTheDocument();
  });

  it('keeps a failed orb until it is clicked, then reveals that task', () => {
    const onReveal = vi.fn();
    setState([running('a', 'Grant discovery scan')]);
    const { rerender } = render(<AgentOrbLayer nonprofitId="org-1" onReveal={onReveal} />);

    setState([
      {
        ...running('a', 'Grant discovery scan'),
        status: 'failed',
        resolution: 'failed',
        failureNote: 'Provider timeout',
        resolvedAt: '2026-07-22T10:10:00Z',
      },
    ]);
    rerender(<AgentOrbLayer nonprofitId="org-1" onReveal={onReveal} />);

    const failedOrb = screen.getByTestId('agent-orb-job:a');
    expect(failedOrb).toHaveAttribute('data-orb-phase', 'failed');
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('agent-orb-job:a')).toBeInTheDocument();

    fireEvent.click(failedOrb);
    expect(onReveal).toHaveBeenCalledWith('job:a');
    expect(screen.queryByTestId('agent-orb-job:a')).not.toBeInTheDocument();
  });

  it('collapses overflow past eight orbs into a +N control that opens Tasks', () => {
    const onReveal = vi.fn();
    setState(Array.from({ length: 10 }, (_, index) => running(`t${index}`)));
    render(<AgentOrbLayer nonprofitId="org-1" onReveal={onReveal} />);

    expect(screen.getAllByRole('button')).toHaveLength(9);
    const overflowButton = screen.getByRole('button', {
      name: '2 more agent tasks. Open in Tasks.',
    });
    fireEvent.click(overflowButton);
    expect(onReveal).toHaveBeenCalledWith('');
  });

  it('collapses to a static count badge under reduced motion with many tasks', () => {
    h.reduced.value = true;
    setState(Array.from({ length: 6 }, (_, index) => running(`t${index}`)));
    render(<AgentOrbLayer nonprofitId="org-1" onReveal={vi.fn()} />);

    expect(screen.getByRole('button', { name: '6 tasks running' })).toBeInTheDocument();
    expect(screen.queryByTestId('agent-orb-job:t0')).not.toBeInTheDocument();
  });

  it('renders with corner floating dock positioning when corner prop is true', () => {
    setState([running('a')]);
    render(<AgentOrbLayer nonprofitId="org-1" corner onReveal={vi.fn()} />);
    const layer = screen.getByTestId('agent-orb-layer');
    expect(layer).toHaveAttribute('data-corner', 'true');
    expect(screen.queryByTestId('active-agents-label')).not.toBeInTheDocument();
  });
});
