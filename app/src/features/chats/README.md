---
surface: chats
purpose: Let an operator search, switch, and manage their conversation history with Phil from inside the Phil sheet.
audience: operator
status: shipped
authority: >-
  No table of its own and no approval surface (D-2026-12-09b). Reads conversation
  threads under the phil_conversations read policy (the feature:phil_ai capability,
  and the person's own thread or a shared one), verified on production by object
  2026-11-10, and delegates thread deletion to PhilConversationsContext, which
  permits deletion only for threads started by the signed-in seat.
reads:
  - '@api intelligenceApi.getConversationById (public.phil_conversations)'
  - '@api intelligenceApi.listConversations (public.phil_conversations, the thread-history door and search index)'
writes: []
upstream: []
downstream: [dashboard]
information_budget:
  primary: Searchable conversation history with Phil across doors, grouped by day.
  secondary:
    - Filter threads by door (All, Workspace, Text, and Slack once present)
    - Start a new conversation with Phil
    - Switch between active and archived threads
  deferred:
    - Delete an owned thread or clear owned history after explicit confirmation
proven_by:
  - 'src/features/chats/history/ChatsWindow.test.tsx'
  - 'src/features/chats/history/ChatsWindowView.test.tsx'
  - 'src/features/chats/history/ChatsWindowFoot.test.tsx'
  - 'src/features/chats/history/ChatsDeleteConfirm.test.tsx'
  - 'src/features/chats/history/ChatsHistoryList.test.tsx'
  - 'src/features/chats/history/chatsHistoryModel.test.ts'
  - 'src/features/chats/conversations/turnChannel.test.ts'
---

# Phil thread history (`ChatsWindow`)

The conversation-history dialog (`history/`), opened exclusively from the History button inside the Phil sheet (`D-2026-12-09b` retired the standalone `Chats` workspace, the left-rail `Chats` button, and all approval controls/badges in this module). Picking a thread makes it active in Phil. Each thread's door (`Workspace`, `Text`, and `Slack` once a turn carries it) is read from its stored turns in `conversations/turnChannel.ts`.
