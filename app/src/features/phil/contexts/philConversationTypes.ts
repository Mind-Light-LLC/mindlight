/** How to resolve threads when removing a workspace folder that still has conversations. */
export type WorkspaceFolderDisposition =
  'delete_all_conversations' | 'move_conversations_to_recent';

// The conversations context interface itself lives (private) in
// src/contexts/PhilConversationsContext.tsx; a stale duplicate that once lived
// here drifted from it and was removed.
