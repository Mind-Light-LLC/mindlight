import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@features/agent-tasks', () => ({
  workspaceLabelForTab: (tab: string) => (tab === 'donors' ? 'Donors' : 'Phil'),
}));

import type { AgentTaskRecord } from '@features/agent-tasks';
import { NeedsYouCard, REVIEW_TAB_ID, WorkingNowCard, reviewTabForRecord } from './PhilPageCards';
import type { LedgerState, WorkingRow } from './philPageModel';

const now = new Date(2026, 10, 13, 11, 0);
const at = (hour: number, minute: number) => new Date(2026, 10, 13, hour, minute).toISOString();
const ready = (waiting: number, working: number): LedgerState => ({
  kind: 'ready',
  waiting,
  working,
});

const record = (n: number, over: Partial<AgentTaskRecord> = {}): AgentTaskRecord => ({
  id: `work_item:w${n}`,
  source: 'work_item',
  sourceRowId: `w${n}`,
  status: 'needs_approval',
  title: `Thank-you texts ${n}`,
  description: null,
  currentStep: null,
  workspaceTabId: 'donors',
  createdAt: at(10, 52),
  updatedAt: at(10, 52),
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  draftExecutable: true,
  canDecide: true,
  canRedraft: false,
  entityVersion: 1,
  observedClock: null,
  changesSinceProposal: null,
  orgClockAtLoad: null,
  ...over,
});

const countOf = (heading: string) =>
  screen.getByRole('heading', { name: heading }).nextElementSibling?.textContent ?? null;

describe('NeedsYouCard', () => {
  it('names who drafted each item, where and when, and sends Review to where it is decided', () => {
    const onReview = vi.fn();
    const proposer = {
      kind: 'mcp_key' as const,
      keyId: 'k1',
      keyName: 'Funder bot',
      actsForUserId: null,
      clientLabel: null,
    };
    const second = record(2, { proposer });
    render(
      <NeedsYouCard
        state={ready(2, 0)}
        waiting={[record(1), second]}
        now={now}
        onReview={onReview}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('Thank-you texts 1')).toBeTruthy();
    expect(screen.getByText(/^Drafted by Phil · Donors · 10:52\sAM$/)).toBeTruthy();
    expect(screen.getByText(/^Proposed by Funder bot · Donors/)).toBeTruthy();
    expect(countOf('Needs you')).toBe('2');
    const reviews = screen.getAllByRole('button', { name: 'Review' });
    expect(reviews).toHaveLength(2);
    fireEvent.click(reviews[1] as HTMLElement);
    expect(onReview).toHaveBeenCalledWith(second);
    expect(reviewTabForRecord(second)).toBe('donors');
    expect(reviewTabForRecord(record(3, { workspaceTabId: 'grants' }))).toBe('grants');
    expect(reviewTabForRecord(record(4, { workspaceTabId: 'phil' }))).toBe('home:phil');
    expect(REVIEW_TAB_ID).toBe('home:phil');
  });

  it('shows the first four and counts the rest', () => {
    const waiting = [1, 2, 3, 4, 5, 6].map((n) => record(n));
    render(
      <NeedsYouCard
        state={ready(6, 0)}
        waiting={waiting}
        now={now}
        onReview={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button', { name: 'Review' })).toHaveLength(4);
    expect(screen.getByText(/^2 more waiting\./)).toBeTruthy();
    expect(countOf('Needs you')).toBe('6');
  });

  it('shows no count while loading, and offers a retry when the read fails', () => {
    const onRetry = vi.fn();
    const { unmount } = render(
      <NeedsYouCard
        state={{ kind: 'loading' }}
        waiting={[]}
        now={now}
        onReview={vi.fn()}
        onRetry={onRetry}
      />,
    );
    expect(countOf('Needs you')).toBeNull();
    unmount();
    render(
      <NeedsYouCard
        state={{ kind: 'error' }}
        waiting={[]}
        now={now}
        onReview={vi.fn()}
        onRetry={onRetry}
      />,
    );
    const card = screen.getByTestId('phil-needs-you');
    expect(
      within(card).getByText('The approvals waiting in this workspace did not load.'),
    ).toBeTruthy();
    fireEvent.click(within(card).getByRole('button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says plainly when nothing waits', () => {
    render(
      <NeedsYouCard
        state={ready(0, 0)}
        waiting={[]}
        now={now}
        onReview={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText(/^Nothing waits on a decision\./)).toBeTruthy();
    expect(countOf('Needs you')).toBeNull();
  });
});

describe('WorkingNowCard', () => {
  const row = (over: Partial<WorkingRow>): WorkingRow => ({
    id: 'job:j1',
    title: 'Board packet',
    progress: null,
    note: null,
    since: null,
    queued: false,
    ...over,
  });

  it('draws the step counts a job reports and how long ago it started', () => {
    const rows = [
      row({
        progress: { done: 3, total: 5, message: 'Pulling outcomes' },
        note: 'Pulling outcomes',
        since: at(10, 51),
      }),
    ];
    render(<WorkingNowCard state={ready(0, 1)} rows={rows} now={now} onRetry={vi.fn()} />);
    const bar = screen.getByRole('progressbar', { name: 'Board packet progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuemax')).toBe('5');
    expect(screen.getByText('3 of 5')).toBeTruthy();
    expect(screen.getByText('Pulling outcomes · started 9 min ago')).toBeTruthy();
  });

  it('marks a queued run and draws no bar without reported progress', () => {
    const rows = [row({ queued: true, note: 'Waiting to start' })];
    render(<WorkingNowCard state={ready(0, 1)} rows={rows} now={now} onRetry={vi.fn()} />);
    expect(screen.getByText('Queued')).toBeTruthy();
    expect(screen.getByText('Waiting to start')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('says plainly when nothing runs, and offers a retry when the read fails', () => {
    const onRetry = vi.fn();
    const { unmount } = render(
      <WorkingNowCard state={ready(0, 0)} rows={[]} now={now} onRetry={onRetry} />,
    );
    expect(screen.getByText('Phil is not running anything right now.')).toBeTruthy();
    unmount();
    render(<WorkingNowCard state={{ kind: 'error' }} rows={[]} now={now} onRetry={onRetry} />);
    const card = screen.getByTestId('phil-working-now');
    expect(within(card).getByText('What Phil is running did not load.')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows Stop or Cancel only for leadership on job rows and surfaces cancel errors', () => {
    const onCancelJob = vi.fn();
    const { rerender } = render(
      <WorkingNowCard
        state={ready(0, 2)}
        rows={[
          row({ id: 'job:j1', title: 'Board packet', queued: false }),
          row({ id: 'work_item:w1', title: 'Approved grant note', queued: false }),
        ]}
        now={now}
        onRetry={vi.fn()}
        canCancelJobs={false}
        onCancelJob={onCancelJob}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Stop Board packet' })).toBeNull();

    rerender(
      <WorkingNowCard
        state={ready(0, 2)}
        rows={[
          row({ id: 'job:j1', title: 'Board packet', queued: false }),
          row({ id: 'job:j2', title: 'Donor sync', queued: true }),
          row({ id: 'work_item:w1', title: 'Approved grant note', queued: false }),
        ]}
        now={now}
        onRetry={vi.fn()}
        canCancelJobs={true}
        cancelError="Could not stop this Phil job. Please retry."
        onCancelJob={onCancelJob}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stop Board packet' }));
    expect(onCancelJob).toHaveBeenCalledWith('j1');
    expect(screen.getByRole('button', { name: 'Cancel Donor sync' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Approved grant note/ })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Could not stop this Phil job.');
  });
});
