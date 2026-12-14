import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChatsWindowFoot, type ChatsWindowFootProps } from './ChatsWindowFoot';

/**
 * Clear history in the Chats window's foot: it deletes only what this seat
 * started, asks once, says it cannot be undone, and says so when nothing was
 * deleted.
 */
function renderFoot(props: Partial<ChatsWindowFootProps> = {}) {
  const handlers = {
    onChooseView: vi.fn(),
    onClearHistory: vi.fn(async () => ({ error: null as Error | null })),
  };
  render(
    <ChatsWindowFoot view="active" archivedCount={1} ownedCount={2} {...handlers} {...props} />,
  );
  return handlers;
}

describe('ChatsWindowFoot', () => {
  it('keeps the way into Archived beside Clear history', async () => {
    const user = userEvent.setup();
    const { onChooseView } = renderFoot();
    await user.click(screen.getByRole('button', { name: 'Archived (1)' }));
    expect(onChooseView).toHaveBeenCalledWith('archived');
    expect(screen.getByRole('button', { name: 'Clear history' })).toBeInTheDocument();
  });

  it('counts only what this seat started, archived included, and keeps shared threads', async () => {
    const user = userEvent.setup();
    const { onClearHistory } = renderFoot();
    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    const confirm = screen.getByRole('group', { name: 'Delete all' });
    expect(confirm).toHaveTextContent(
      'Delete all 2 conversations you started, archived ones too? Conversations teammates shared with you stay. This cannot be undone.',
    );
    await user.click(within(confirm).getByRole('button', { name: 'Delete all' }));
    expect(onClearHistory).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: 'Delete all' })).toBeNull();
  });

  it('says nothing was deleted when the delete fails, and stays open to retry', async () => {
    const user = userEvent.setup();
    const onClearHistory = vi.fn(async () => ({ error: new Error('network') }));
    renderFoot({ onClearHistory });
    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    await user.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nothing was deleted. Check your connection, then try again.',
    );
    expect(screen.getByRole('group', { name: 'Delete all' })).toBeInTheDocument();
  });

  it('backs out on Cancel without deleting', async () => {
    const user = userEvent.setup();
    const { onClearHistory } = renderFoot();
    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClearHistory).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Clear history' })).toBeInTheDocument();
  });

  it('is not offered when this seat owns nothing, or cannot delete', () => {
    renderFoot({ ownedCount: 0 });
    expect(screen.queryByRole('button', { name: 'Clear history' })).toBeNull();
  });

  it('is not offered without a way to clear', () => {
    renderFoot({ onClearHistory: undefined });
    expect(screen.queryByRole('button', { name: 'Clear history' })).toBeNull();
  });
});
