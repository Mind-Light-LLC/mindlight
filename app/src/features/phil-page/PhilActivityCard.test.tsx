import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilActivityCard } from './PhilActivityCard';
import { collapseFragments, type ActivityRow } from './philPageActivity';
import type { PhilPageLog } from './usePhilPageData';

const now = new Date(2026, 10, 13, 11, 0);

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

const row = (n: number, over: Partial<ActivityRow> = {}): ActivityRow => ({
  id: `t${n}`,
  createdAt: new Date(2026, 10, 13, 10, 50 - n).toISOString(),
  who: `Teammate ${n}`,
  door: 'iMessage',
  asked: `Question ${n}`,
  question: `Question ${n}`,
  reply: `Reply ${n}`,
  result: { kind: 'answered', label: 'Answered', tone: 'done', reason: null },
  sessionKey: 'u1|imessage',
  latencyMs: null,
  citationCount: null,
  ...over,
});

const fragment = (n: number) =>
  row(n, { result: { kind: 'fragment', label: 'Voice fragment', tone: 'off', reason: null } });

function renderCard(
  rows: ActivityRow[],
  over: Partial<PhilPageLog> = {},
  selectedId: string | null = null,
) {
  const onSelect = vi.fn();
  const view = render(
    <PhilActivityCard
      log={log({ rows, ...over })}
      items={collapseFragments(rows)}
      now={now}
      selectedId={selectedId}
      onSelect={onSelect}
    />,
  );
  return { ...view, onSelect };
}

describe('PhilActivityCard', () => {
  it('tells a viewer the policy hands nothing who can see the log, and lists nothing', () => {
    renderCard([row(1)], { readable: false });
    const card = screen.getByTestId('phil-activity');
    expect(card.textContent).toContain('open to workspace owners and admins');
    expect(within(card).queryByText('Question 1')).toBeNull();
  });

  it('makes each turn a button with when, who, what was asked, the reply and the label', () => {
    const { onSelect } = renderCard([
      row(1, { who: 'Maya Chen' }),
      row(2, { who: 'User 38ec91c1' }),
    ]);
    expect(screen.getByRole('list', { name: "Phil's turns, newest first" })).toBeTruthy();
    expect(screen.getByText('Maya Chen')).toBeTruthy();
    expect(screen.getByText('User 38ec91c1')).toBeTruthy();
    expect(screen.getByText('Phil: Reply 1')).toBeTruthy();
    expect(screen.getAllByText('Answered')).toHaveLength(2);
    expect(screen.getByText(/^10:49\sAM$/)).toBeTruthy();
    fireEvent.click(screen.getByText('Question 1').closest('button') as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith('t1');
  });

  it('marks the chosen turn as current', () => {
    renderCard([row(1), row(2)], {}, 't2');
    const current = document.querySelector('[aria-current="true"]');
    expect(current?.getAttribute('data-turn-id')).toBe('t2');
  });

  it('collapses a run of voice fragments into one row that expands', () => {
    renderCard([row(1), fragment(2), fragment(3), fragment(4), row(5)]);
    const group = screen.getByRole('button', { name: /One voice recording, 3 fragments/ });
    expect(group.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Question 3')).toBeNull();
    fireEvent.click(group);
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Question 3')).toBeTruthy();
  });

  it('pages older turns only when there are more, and says when it is loading them', () => {
    const loadMore = vi.fn();
    const { unmount } = renderCard([row(1)], { hasMore: true, loadMore });
    fireEvent.click(screen.getByRole('button', { name: 'Show more turns' }));
    expect(loadMore).toHaveBeenCalledTimes(1);
    unmount();
    renderCard([row(1)], { hasMore: true, loadingMore: true });
    expect(
      screen.getByRole('button', { name: 'Loading more turns' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('separates an empty log from a failed read, and keeps rows when only the next page fails', () => {
    const retry = vi.fn();
    const { unmount } = renderCard([]);
    expect(screen.getByText(/^No turns in the log yet\./)).toBeTruthy();
    unmount();
    const failed = renderCard([], { error: true, retry });
    expect(screen.getByText("Phil's turn log did not load.")).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('phil-activity')).getByRole('button'));
    expect(retry).toHaveBeenCalledTimes(1);
    failed.unmount();
    renderCard([row(1)], { error: true });
    expect(screen.getByText('Question 1')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('next turns did not load');
  });
});
