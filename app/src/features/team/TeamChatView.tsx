import React from 'react';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import ChatSubtab from './internal/components/ChatSubtab';

/**
 * Team Chat, a full-window workspace of its own (Dishant, 2026-11-16).
 *
 * Mounts `ChatSubtab` directly onto the base surface edge-to-edge without a
 * separate page header or floating card wrapper.
 */
const TeamChatView = () => {
  const { nonprofit, team } = useWorkspaceData();

  return (
    <div
      data-testid="team-chat-workspace"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        flex: 1,
        minHeight: 0,
      }}
    >
      <ChatSubtab team={team} nonprofit={nonprofit} fillWorkspace baseSurface />
    </div>
  );
};

export default TeamChatView;
