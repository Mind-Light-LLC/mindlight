/**
 * Team Chat renders `ChatSubtab` directly as the full-window base surface
 * inside `team-chat-workspace`, without `WorkspaceChromeHeader` or a card grid.
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  chatProps: null as Record<string, unknown> | null,
}));
const NONPROFIT = { id: 'org-1', name: 'Test Org' };
const TEAM = [{ id: 'm-1', profile_id: 'u-1', status: 'active' }];

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ nonprofit: NONPROFIT, team: TEAM }),
}));
vi.mock('./internal/components/ChatSubtab', () => ({
  default: (props: Record<string, unknown>) => {
    seen.chatProps = props;
    return <div data-testid="chat-body">chat-body</div>;
  },
}));

import TeamChatView from './TeamChatView';

describe('TeamChatView', () => {
  beforeEach(() => {
    seen.chatProps = null;
  });

  it('renders ChatSubtab directly inside the full-window team-chat-workspace with fillWorkspace and baseSurface', () => {
    render(<TeamChatView />);
    const workspace = screen.getByTestId('team-chat-workspace');
    const chat = screen.getByTestId('chat-body');

    expect(workspace).toContainElement(chat);
    expect(workspace.style.display).toBe('flex');
    expect(workspace.style.flexDirection).toBe('column');
    expect(workspace.style.width).toBe('100%');
    expect(workspace.style.height).toBe('100%');
    expect(workspace.style.minHeight).toBe('0');
    expect(workspace.style.gap).toBe('');
    expect(seen.chatProps).toMatchObject({
      team: TEAM,
      nonprofit: NONPROFIT,
      fillWorkspace: true,
      baseSurface: true,
    });
  });

  it('omits WorkspaceChromeHeader and card-grid chrome so the window is purely the chat surface', () => {
    render(<TeamChatView />);
    const workspace = screen.getByTestId('team-chat-workspace');

    expect(screen.queryByTestId('workspace-chrome-header')).toBeNull();
    expect(workspace.querySelector('[data-page="team-chat"]')).toBeNull();
    expect(screen.queryByTestId('grid-arrange')).toBeNull();
  });
});
