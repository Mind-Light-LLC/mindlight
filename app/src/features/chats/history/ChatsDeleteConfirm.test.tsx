import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { canDeleteConversation, type ChatsHistoryRow } from './chatsHistoryModel';
import { ChatsWindowView, type ChatsWindowViewProps } from './ChatsWindowView';

/**
 * Deleting history from the Chats window: one thread from its row, or every
 * thread this seat started from Clear history. Both ask once, both say it
 * cannot be undone, and neither reaches a teammate's shared thread.
 */

const ME = 'user-me';

function row(id: string, title: string, extra: Partial<ChatsHistoryRow> = {}): ChatsHistoryRow {
  return {
    id,
    title,
    updatedAt: '2026-11-13T10:00:00',
    preview: '',
    workspaceLabel: null,
    archived: false,
    ownerUserId: ME,
    doors: ['workspace'],
    ...extra,
  };
}

const ROWS: ChatsHistoryRow[] = [
  row('mine', 'Board packet'),
  row('shared', 'Team budget', { ownerUserId: 'user-teammate' }),
  row('old', 'Old appeal', { archived: true }),
];

function renderView(props: Partial<ChatsWindowViewProps> = {}) {
  const handlers = {
    onClose: vi.fn(),
    onPick: vi.fn(),
    onRetry: vi.fn(),
    onRetryIndex: vi.fn(),
    onDelete: vi.fn(),
    onClearHistory: vi.fn(async () => ({ error: null as Error | null })),
  };
  render(
    <ChatsWindowView
      rows={ROWS}
      index={{}}
      indexLoading={false}
      indexError={false}
      listLoaded
      activeId={null}
      viewerId={ME}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-13T12:00:00'));
});

afterEach(() => {
  vi.useRealTimers();
  resetOverlayRuntime();
});

describe('canDeleteConversation', () => {
  it('lets the owner delete, and nobody delete a teammate thread', () => {
    expect(canDeleteConversation({ ownerUserId: ME }, ME)).toBe(true);
    expect(canDeleteConversation({ ownerUserId: 'someone-else' }, ME)).toBe(false);
    // A thread made in this session has no recorded owner yet; it is the viewer's.
    expect(canDeleteConversation({ ownerUserId: null }, ME)).toBe(true);
    // Signed out, nothing is deletable.
    expect(canDeleteConversation({ ownerUserId: ME }, null)).toBe(false);
  });
});

describe('deleting one conversation', () => {
  it('offers delete on the rows this seat owns and not on a shared one', () => {
    renderView();
    expect(screen.getByRole('button', { name: 'Delete Board packet' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Team budget' })).toBeNull();
  });

  it('asks once, says it cannot be undone, then deletes', async () => {
    const user = userEvent.setup();
    const { onDelete, onClose } = renderView();
    await user.click(screen.getByRole('button', { name: 'Delete Board packet' }));
    const confirm = screen.getByRole('group', { name: 'Delete' });
    expect(confirm).toHaveTextContent('Delete "Board packet"? This cannot be undone.');
    // Focus lands on Cancel, so a habitual Enter keeps the thread.
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith('mine');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('backs out on Cancel or Escape without deleting or closing the window', async () => {
    const user = userEvent.setup();
    const { onDelete, onClose } = renderView();
    await user.click(screen.getByRole('button', { name: 'Delete Board packet' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Board packet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Board packet' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Delete' })).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('offers no delete at all when the window is given no way to delete', () => {
    renderView({ onDelete: undefined });
    expect(screen.queryAllByTestId('chats-history-delete')).toHaveLength(0);
  });
});
