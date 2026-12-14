import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChatsHistoryList, type ChatsHistoryListProps } from './ChatsHistoryList';
import type { ChatsHistoryGroup, ChatsHistoryRow } from './chatsHistoryModel';

/** Local stamps against a fixed now, so the times read the same in any timezone. */
const NOW = new Date('2026-11-13T12:00:00');

function row(id: string, extra: Partial<ChatsHistoryRow> = {}): ChatsHistoryRow {
  return {
    id,
    title: `Thread ${id}`,
    updatedAt: '2026-11-13T10:52:00',
    preview: '',
    workspaceLabel: null,
    archived: false,
    ownerUserId: null,
    doors: ['workspace'],
    ...extra,
  };
}

const GROUPS: ChatsHistoryGroup[] = [
  {
    id: 'today',
    label: 'Today',
    rows: [
      row('donors', { title: 'First-time donors this month' }),
      row('coats', {
        title: 'Coat count',
        doors: ['workspace', 'text'],
        workspaceLabel: 'Programs',
      }),
    ],
  },
  {
    id: 'yesterday',
    label: 'Yesterday',
    rows: [row('cash', { title: 'Cash on hand', updatedAt: '2026-11-12T18:02:00', doors: null })],
  },
];

function renderList(props: Partial<ChatsHistoryListProps> = {}) {
  const onPick = vi.fn();
  const onShowMore = vi.fn();
  render(
    <ChatsHistoryList
      status={{ kind: 'rows' }}
      groups={GROUPS}
      activeId="coats"
      hiddenCount={0}
      now={NOW}
      onPick={onPick}
      onShowMore={onShowMore}
      {...props}
    />,
  );
  return { onPick, onShowMore };
}

const rowNamed = (name: RegExp) => screen.getByRole('button', { name });

describe('ChatsHistoryList rows', () => {
  it('heads each day group and keeps its rows in order', () => {
    renderList();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Today',
      'Yesterday',
    ]);
    expect(screen.getAllByTestId('chats-history-row').map((r) => r.textContent)).toEqual([
      expect.stringContaining('First-time donors this month'),
      expect.stringContaining('Coat count'),
      expect.stringContaining('Cash on hand'),
    ]);
  });

  it('reads a row as its title, doors, folder, and time with no waiting approval chip', () => {
    renderList();
    const donors = within(rowNamed(/First-time donors/));
    expect(donors.getByText('Workspace')).toBeInTheDocument();
    expect(donors.getByText(/10:52\sAM/)).toBeInTheDocument();
    expect(donors.queryByText(/waiting/)).toBeNull();
    const coats = within(rowNamed(/Coat count/));
    expect(coats.getByText('Workspace')).toBeInTheDocument();
    expect(coats.getByText('Text')).toBeInTheDocument();
    expect(coats.getByText('Programs')).toBeInTheDocument();
    expect(coats.queryByText(/waiting/)).toBeNull();
  });

  it('names a row by its title and describes it by its door and time', () => {
    renderList();
    const donors = screen.getByRole('button', { name: 'First-time donors this month' });
    expect(donors).toHaveAccessibleDescription(/Workspace.*10:52\sAM/);
    const cash = screen.getByRole('button', { name: 'Cash on hand' });
    expect(cash).toHaveAccessibleDescription(/6:02\sPM/);
    expect(cash.getAttribute('aria-describedby')?.split(' ')).toHaveLength(1);
  });

  it('names no door while a thread has not been read, rather than guessing', () => {
    renderList();
    const cash = within(rowNamed(/Cash on hand/));
    expect(cash.queryByText('Workspace')).toBeNull();
    expect(cash.queryByText('Text')).toBeNull();
    expect(cash.getByText(/6:02\sPM/)).toBeInTheDocument();
  });

  it('marks the open thread and hands a picked row up', async () => {
    const user = userEvent.setup();
    const { onPick } = renderList();
    expect(rowNamed(/Coat count/)).toHaveAttribute('aria-current', 'true');
    expect(rowNamed(/First-time donors/)).not.toHaveAttribute('aria-current');
    await user.click(rowNamed(/First-time donors/));
    expect(onPick).toHaveBeenCalledWith('donors');
  });

  it('offers what is past the page as Show N more, never a silent cap', async () => {
    const user = userEvent.setup();
    const { onShowMore } = renderList({ hiddenCount: 21 });
    await user.click(screen.getByRole('button', { name: 'Show 21 more' }));
    expect(onShowMore).toHaveBeenCalledTimes(1);
  });
});
