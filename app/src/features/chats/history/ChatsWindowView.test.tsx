import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import type { ConversationDoor, ConversationIndexEntry } from '../conversations/turnChannel';
import type { ChatsHistoryRow } from './chatsHistoryModel';
import { ChatsWindowView, type ChatsWindowViewProps } from './ChatsWindowView';

function row(
  id: string,
  title: string,
  updatedAt: string,
  doors: ConversationDoor[] | null,
  extra: Partial<ChatsHistoryRow> = {},
): ChatsHistoryRow {
  return {
    id,
    title,
    updatedAt,
    preview: '',
    workspaceLabel: null,
    archived: false,
    ownerUserId: null,
    doors,
    ...extra,
  };
}

/** Local stamps against a pinned clock, so the day groups hold in any timezone. */
const ROWS: ChatsHistoryRow[] = [
  row('donors', 'First-time donors this month', '2026-11-13T10:52:00', ['workspace']),
  row('cash', 'Cash on hand for the board', '2026-11-12T18:02:00', ['text']),
  row('harbor', 'Harbor Fund report', '2026-11-04T09:00:00', ['workspace']),
  row('appeal', 'Spring appeal', '2026-10-02T09:00:00', ['workspace'], { archived: true }),
];

const INDEX: Record<string, ConversationIndexEntry> = {
  harbor: { doors: ['workspace'], text: 'draft the outcomes section\nmaria lopez ran the pantry.' },
};

function renderView(props: Partial<ChatsWindowViewProps> = {}) {
  const handlers = { onClose: vi.fn(), onPick: vi.fn(), onRetry: vi.fn(), onRetryIndex: vi.fn() };
  render(
    <ChatsWindowView
      rows={ROWS}
      index={INDEX}
      indexLoading={false}
      indexError={false}
      listLoaded
      activeId={null}
      {...handlers}
      {...props}
    />,
  );
  return { ...handlers, dialog: () => screen.getByRole('dialog', { name: 'Chats' }) };
}

const rowsShown = () => screen.queryAllByTestId('chats-history-row');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-13T12:00:00'));
});

afterEach(() => {
  vi.useRealTimers();
  resetOverlayRuntime();
});

describe('ChatsWindowView dialog', () => {
  it('opens as a labelled modal with the history header, search and door filters', () => {
    const { dialog } = renderView();
    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    const window = within(dialog());
    expect(window.getByText('Every conversation with Phil, from every door')).toBeInTheDocument();
    const search = window.getByRole('searchbox', { name: 'Search conversations' });
    expect(search).toHaveAttribute('placeholder', 'Search conversations, people or records');
    expect(search).toHaveFocus();
    expect(window.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(window.getByRole('button', { name: 'Workspace' })).toBeEnabled();
    expect(window.getByRole('button', { name: 'Text' })).toBeEnabled();
    expect(window.queryByRole('button', { name: 'Slack' })).toBeNull();
    expect(window.getByText('3 conversations')).toBeInTheDocument();
    expect(window.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Today',
      'Yesterday',
      'Earlier this month',
    ]);
  });

  it('paints the scene it is given, since it renders outside the frame', () => {
    renderView({ scene: 'evening' });
    expect(screen.getByTestId('chats-window').parentElement).toHaveAttribute(
      'data-chats-scene',
      'evening',
    );
  });

  it('closes on Escape, but clears a search first', async () => {
    const user = userEvent.setup();
    const { onClose } = renderView();
    const search = screen.getByRole('searchbox', { name: 'Search conversations' });
    await user.type(search, 'zebra');
    await user.keyboard('{Escape}');
    expect(search).toHaveValue('');
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the window', async () => {
    const user = userEvent.setup();
    const { dialog } = renderView();
    for (let i = 0; i < 14; i += 1) {
      await user.tab();
      expect(dialog().contains(document.activeElement)).toBe(true);
    }
  });

  it('closes from its own button and from the scrim, and starts a chat from New chat', async () => {
    const user = userEvent.setup();
    const { onClose, onPick, dialog } = renderView();
    await user.click(within(dialog()).getByRole('button', { name: 'Close Chats' }));
    const scrim = screen
      .getAllByRole('button', { name: 'Close Chats' })
      .find((button) => !dialog().contains(button));
    if (!scrim) throw new Error('scrim missing');
    await user.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(onPick).toHaveBeenCalledWith(null);
  });
});

describe('ChatsWindowView list', () => {
  it('filters by the door each thread came through', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'Text' }));
    expect(screen.getByRole('button', { name: 'Text' })).toHaveAttribute('aria-pressed', 'true');
    expect(rowsShown()).toHaveLength(1);
    expect(screen.getByText('1 conversation')).toBeInTheDocument();
  });

  it('offers Slack only once a thread came through it', () => {
    renderView({ rows: [...ROWS, row('coats', 'Coat count', '2026-11-13T09:41:00', ['slack'])] });
    expect(screen.getByRole('button', { name: 'Slack' })).toBeInTheDocument();
  });

  it('searches the words inside each thread, not only its title', async () => {
    const user = userEvent.setup();
    renderView();
    await user.type(screen.getByRole('searchbox', { name: 'Search conversations' }), 'maria');
    expect(rowsShown()).toHaveLength(1);
    expect(rowsShown()[0]).toHaveTextContent('Harbor Fund report');
  });

  it('never caps silently: Show N more reveals the rest', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 25 }, (_, i) =>
      row(`t${i}`, `Thread ${i}`, '2026-11-13T09:00:00', ['workspace']),
    );
    renderView({ rows: many });
    expect(rowsShown()).toHaveLength(20);
    expect(screen.getByText('25 conversations')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show 5 more' }));
    expect(rowsShown()).toHaveLength(25);
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull();
  });

  it('keeps archived threads behind Archived (N)', async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole('button', { name: /Spring appeal/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Archived (1)' }));
    expect(rowsShown()).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Spring appeal/ })).toBeInTheDocument();
    expect(screen.getByText('1 archived')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to chats' }));
    expect(rowsShown()).toHaveLength(3);
  });
});

describe('ChatsWindowView states', () => {
  it('shows rows shaped like the list until the history has been read', () => {
    renderView({ listLoaded: false });
    expect(screen.getByRole('status', { name: 'Loading conversations' })).toBeInTheDocument();
    expect(rowsShown()).toHaveLength(0);
  });

  it('waits on a door filter while the turns are read', async () => {
    const user = userEvent.setup();
    renderView({ index: null, indexLoading: true });
    await user.click(screen.getByRole('button', { name: 'Text' }));
    expect(screen.getByRole('status', { name: 'Loading conversations' })).toBeInTheDocument();
  });

  it('switches the door filters off and says so when the turns cannot be read', async () => {
    const user = userEvent.setup();
    const { onRetryIndex } = renderView({ index: null, indexError: true });
    expect(screen.getByRole('button', { name: 'Text' })).toBeDisabled();
    expect(rowsShown()).toHaveLength(3);
    expect(
      screen.getByText("Could not read each thread's turns; search covers titles."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryIndex).toHaveBeenCalledTimes(1);
  });

  it('tells a failed read from an empty history', async () => {
    const user = userEvent.setup();
    const { onRetry } = renderView({ rows: [], index: null, indexError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Your conversations could not be loaded');
    expect(screen.queryByText('No conversations yet')).toBeNull();
    // A read that failed counted nothing; it does not claim zero.
    expect(screen.queryByText(/^0 conversations$/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says when there is nothing yet, with a way to start', async () => {
    const user = userEvent.setup();
    const { onPick } = renderView({ rows: [], index: {} });
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
    const starts = screen.getAllByRole('button', { name: 'New chat' });
    await user.click(starts[starts.length - 1]);
    expect(onPick).toHaveBeenCalledWith(null);
  });
});
