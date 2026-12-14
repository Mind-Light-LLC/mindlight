import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', email: 'alex@mindlight.studio' } }),
}));

vi.mock('../../hooks/useTeamChat', () => ({
  default: () => ({
    channels: [{ id: 'ch-general', name: 'general', is_dm: false }],
    messages: [],
    activeChannelId: 'ch-general',
    activeChannel: { id: 'ch-general', name: 'general', is_dm: false },
    loading: false,
    sending: false,
    philReplying: false,
    unreadCounts: {},
    totalUnread: 0,
    userProfiles: {},
    hasMoreOlder: false,
    loadingOlder: false,
    loadOlderMessages: vi.fn(),
    sendMessage: vi.fn(),
    createChannel: vi.fn(),
    selectChannel: vi.fn(),
    deleteChannel: vi.fn(),
    openDirectMessage: vi.fn(),
    editMessage: vi.fn(),
    deleteMessage: vi.fn(),
    toggleReaction: vi.fn(),
  }),
}));

vi.mock('../../hooks/useTeamChatPresence', () => ({
  default: () => ({
    onlineUserIds: new Set<string>(),
    typists: [],
    notifyTyping: vi.fn(),
    channelReads: {},
    markRead: vi.fn(),
  }),
}));

vi.mock('../../hooks/useTeamChatSkillRunner', () => ({
  useTeamChatSkillRunner: () => ({
    runSkill: vi.fn(),
  }),
}));

vi.mock('./chat/ChannelSidebar', () => ({
  default: () => <div data-testid="channel-sidebar">channels</div>,
}));

vi.mock('./chat/MessageList', () => ({
  default: () => <div data-testid="message-list">messages</div>,
}));

vi.mock('./chat/ComposeBar', () => ({
  default: () => <div data-testid="compose-bar">compose</div>,
}));

import ChatSubtab from './ChatSubtab';

describe('ChatSubtab', () => {
  const team = [
    { id: 'm-1', profile_id: 'u-1', profiles: { full_name: 'Alex' }, status: 'active' },
  ];
  const nonprofit = { id: 'org-1' };

  it('renders flush on the base surface without a permanent right-hand ChatPhilAside column', () => {
    const { container } = render(
      <ChatSubtab team={team} nonprofit={nonprofit} fillWorkspace baseSurface />,
    );
    const shell = container.firstElementChild as HTMLElement;

    expect(shell.style.width).toBe('100%');
    expect(shell.style.height).toBe('100%');
    expect(shell.style.borderRadius).toBe('0');
    expect(shell.style.boxShadow).toBe('none');
    expect(shell.style.background).toBe('var(--ml-color-bg-app, transparent)');

    expect(screen.getByTestId('channel-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('message-list')).toBeInTheDocument();
    expect(screen.getByTestId('compose-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('team-chat-phil-aside')).toBeNull();

    fireEvent.click(screen.getByTestId('team-chat-info-toggle'));
    expect(screen.getByTestId('team-chat-phil-aside')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('team-chat-phil-aside')).toBeNull();
  });
});
