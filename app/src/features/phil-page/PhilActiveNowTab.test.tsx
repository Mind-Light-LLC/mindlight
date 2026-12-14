import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecentConversationsCard } from './PhilActiveNowTab';
import type { ActivityRow } from './philPageActivity';
import type { PhilPageLog } from './usePhilPageData';

const now = new Date(2026, 10, 13, 21, 0);

const row = (id: string, minute: number): ActivityRow => ({
  id,
  createdAt: new Date(2026, 10, 13, 20, minute).toISOString(),
  who: 'Dana Ruiz',
  door: 'Workspace',
  asked: 'Q',
  question: 'Q',
  reply: null,
  result: { kind: 'waiting', label: 'Waiting on you', tone: 'wait', reason: null },
  sessionKey: 'dana|web',
  latencyMs: null,
  citationCount: null,
});

const log = (over: Partial<PhilPageLog>): PhilPageLog => ({
  readable: true,
  rows: [],
  loading: false,
  error: false,
  hasMore: false,
  loadingMore: false,
  loadMore: vi.fn(),
  retry: vi.fn(),
  ...over,
});

describe('RecentConversationsCard', () => {
  it('lists one row per conversation that opens its newest turn', () => {
    const onOpenTurn = vi.fn();
    render(
      <RecentConversationsCard
        log={log({ rows: [row('t2', 12), row('t1', 11)] })}
        now={now}
        onOpenTurn={onOpenTurn}
      />,
    );
    const open = screen.getByRole('button', { name: "Open Dana Ruiz's conversation in Activity" });
    expect(open.textContent).toContain('2 turns');
    expect(open.textContent).toContain('Waiting on you 2');
    fireEvent.click(open);
    expect(onOpenTurn).toHaveBeenCalledWith('t2');
  });

  it('separates a quiet hour, a failed read and a viewer the log is closed to', () => {
    const retry = vi.fn();
    const { unmount } = render(
      <RecentConversationsCard log={log({})} now={now} onOpenTurn={vi.fn()} />,
    );
    expect(screen.getByText('Nobody has talked with Phil in the last hour.')).toBeTruthy();
    unmount();
    const failed = render(
      <RecentConversationsCard log={log({ error: true, retry })} now={now} onOpenTurn={vi.fn()} />,
    );
    expect(screen.getByText('Recent conversations did not load.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button'));
    expect(retry).toHaveBeenCalledTimes(1);
    failed.unmount();
    render(
      <RecentConversationsCard
        log={log({ readable: false, rows: [row('t1', 11)] })}
        now={now}
        onOpenTurn={vi.fn()}
      />,
    );
    expect(screen.getByText(/open to workspace owners and admins/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
