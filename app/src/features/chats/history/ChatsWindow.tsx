import { useMemo } from 'react';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { useConversationIndex } from '../conversations/turnChannel';
import {
  buildHistoryRows,
  readChatsConversation,
  type ChatsConversation,
} from './chatsHistoryModel';
import { ChatsWindowView } from './ChatsWindowView';

export interface ChatsWindowProps {
  open: boolean;
  onClose: () => void;
  nonprofitId: string;
  userId: string | null;
  /** The workspace scene; the window is portalled outside the frame that publishes it. */
  scene?: 'morning' | 'evening';
  /** Raise the Phil window on whatever thread is now active. */
  onOpenThread: () => void;
}

/**
 * One history of every conversation with Phil from every door, opened from the
 * History control inside the Phil sheet. Reads only while open; a picked row,
 * or New chat, becomes the active thread and opens in Phil. No approvals are
 * decided or badged here (D-2026-12-09b).
 */
export function ChatsWindow(props: ChatsWindowProps) {
  if (!props.open) return null;
  return <ChatsWindowReader {...props} />;
}

function ChatsWindowReader({
  onClose,
  nonprofitId,
  userId,
  scene,
  onOpenThread,
}: ChatsWindowProps) {
  const {
    conversations,
    activeConversationId,
    setActiveConversationId,
    isLoaded,
    refreshConversations,
    deleteConversation,
    clearAllConversations,
  } = usePhilConversations();
  const index = useConversationIndex(nonprofitId, userId);

  const rows = useMemo(() => {
    const list: readonly unknown[] = conversations;
    const known = list
      .map(readChatsConversation)
      .filter((conversation): conversation is ChatsConversation => conversation !== null);
    return buildHistoryRows(known, index.index);
  }, [conversations, index.index]);

  return (
    <ChatsWindowView
      rows={rows}
      index={index.index}
      indexLoading={index.loading}
      indexError={index.error}
      listLoaded={isLoaded}
      activeId={activeConversationId ?? null}
      scene={scene}
      onClose={onClose}
      onPick={(conversationId) => {
        setActiveConversationId(conversationId);
        onClose();
        onOpenThread();
      }}
      onRetry={() => {
        index.refetch();
        void refreshConversations();
      }}
      onRetryIndex={index.refetch}
      viewerId={userId}
      onDelete={deleteConversation}
      onClearHistory={clearAllConversations}
    />
  );
}
