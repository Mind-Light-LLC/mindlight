import { useMemo } from 'react';
import type { PhilConversationSummary } from '../../types';
import { resolveConversationSidebarTitle } from '../../utils/conversationDisplayTitle';
import { partitionPhilSidebarBuckets, sortConversations } from './chatSidebarUtils';

/** Active / archived grouping + sidebar text filter bucketed for WorkspaceFolder partitions. */
export function useSidebarConversationBuckets(
  conversations: PhilConversationSummary[],
  workspaceFolders: string[],
  conversationFilter: string,
) {
  const filteredConversations = useMemo(() => {
    const next = conversations.filter((conversation) => !conversation.archivedAt);
    return sortConversations(next);
  }, [conversations]);

  const archivedConversations = useMemo(() => {
    return sortConversations(conversations.filter((c) => Boolean(c.archivedAt)));
  }, [conversations]);

  const needle = conversationFilter.trim().toLowerCase();

  const visibleActive = useMemo(() => {
    if (!needle) return filteredConversations;
    return filteredConversations.filter((c) => {
      const t = resolveConversationSidebarTitle(c).toLowerCase();
      if (t.includes(needle)) return true;
      const p = typeof c.preview === 'string' ? c.preview.toLowerCase() : '';
      return p.includes(needle);
    });
  }, [filteredConversations, needle]);

  const visibleArchived = useMemo(() => {
    if (!needle) return archivedConversations;
    return archivedConversations.filter((c) => {
      const t = resolveConversationSidebarTitle(c).toLowerCase();
      if (t.includes(needle)) return true;
      const p = typeof c.preview === 'string' ? c.preview.toLowerCase() : '';
      return p.includes(needle);
    });
  }, [archivedConversations, needle]);

  const { pinned, recentUnpinned, folderLabels, byFolderLabel } = useMemo(
    () => partitionPhilSidebarBuckets(visibleActive, workspaceFolders),
    [visibleActive, workspaceFolders],
  );

  const visibleActiveCount = useMemo(() => {
    let n = pinned.length + recentUnpinned.length;
    folderLabels.forEach((label) => {
      n += (byFolderLabel.get(label) ?? []).length;
    });
    return n;
  }, [pinned, recentUnpinned, folderLabels, byFolderLabel]);

  return {
    needle,
    filteredConversations,
    archivedConversations,
    visibleActive,
    visibleArchived,
    pinned,
    recentUnpinned,
    folderLabels,
    byFolderLabel,
    visibleActiveCount,
  };
}
