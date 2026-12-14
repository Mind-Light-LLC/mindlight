/**
 * @module features/team/hooks/useTeamChatFilter
 *
 * Owns the channel-timeline filter (All / Team / Phil / Activity): persisted
 * choice, the filtered message list, and the empty-state hint shown when the
 * active lens has no rows in a channel that does have messages.
 */
import { useCallback, useMemo, useState } from 'react';
import {
  FILTERED_EMPTY_HINTS,
  loadStoredChatFilter,
  messageMatchesChatFilter,
  storeChatFilter,
  type FilterableChatMessage,
  type TeamChatFilter,
} from '../utils/teamChatFilter';

export type UseTeamChatFilterResult<T extends FilterableChatMessage> = {
  filter: TeamChatFilter;
  setFilter: (filter: TeamChatFilter) => void;
  filteredMessages: T[];
  /** Hint for the empty state when the lens hides every loaded message. */
  filteredEmptyHint: string | null;
};

export default function useTeamChatFilter<T extends FilterableChatMessage>(
  messages: T[],
): UseTeamChatFilterResult<T> {
  const [filter, setFilterState] = useState<TeamChatFilter>(loadStoredChatFilter);

  const setFilter = useCallback((next: TeamChatFilter) => {
    setFilterState(next);
    storeChatFilter(next);
  }, []);

  const filteredMessages = useMemo(
    () =>
      filter === 'all' ? messages : messages.filter((m) => messageMatchesChatFilter(m, filter)),
    [messages, filter],
  );

  const filteredEmptyHint =
    filter !== 'all' && messages.length > 0 && filteredMessages.length === 0
      ? FILTERED_EMPTY_HINTS[filter]
      : null;

  return { filter, setFilter, filteredMessages, filteredEmptyHint };
}
