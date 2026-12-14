import { useEffect, useRef, useState } from 'react';
import { intelligenceApi } from '@api';
import type { RecentActivitySummary } from '../runtime/quickStartTypes';
import { EMPTY_RECENT_ACTIVITY } from '../runtime/quickStartTypes';

const CONVERSATION_LIMIT = 5;
const WORK_ITEM_LIMIT = 10;

interface ConversationRow {
  id?: string | null;
  title?: string | null;
  updated_at?: string | null;
}

interface WorkItemRow {
  id?: string | null;
  title?: string | null;
  updated_at?: string | null;
  updatedAt?: string | null;
}

const normalizeConversations = (rows: unknown): RecentActivitySummary['recentConversations'] => {
  if (!Array.isArray(rows)) return [];
  const mapped = rows
    .map((row): RecentActivitySummary['recentConversations'][number] | null => {
      if (!row || typeof row !== 'object') return null;
      const r = row as ConversationRow;
      const id = typeof r.id === 'string' ? r.id : null;
      const updatedAt = typeof r.updated_at === 'string' ? r.updated_at : null;
      if (!id || !updatedAt) return null;
      return {
        id,
        title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : null,
        updatedAt,
      };
    })
    .filter((row): row is RecentActivitySummary['recentConversations'][number] => row !== null);
  mapped.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return mapped.slice(0, CONVERSATION_LIMIT);
};

const normalizeWorkItems = (rows: unknown): RecentActivitySummary['draftWorkItems'] => {
  if (!Array.isArray(rows)) return [];
  const mapped = rows
    .map((row): RecentActivitySummary['draftWorkItems'][number] | null => {
      if (!row || typeof row !== 'object') return null;
      const r = row as WorkItemRow;
      const id = typeof r.id === 'string' ? r.id : null;
      const updatedAt =
        (typeof r.updated_at === 'string' && r.updated_at) ||
        (typeof r.updatedAt === 'string' && r.updatedAt) ||
        null;
      if (!id || !updatedAt) return null;
      return {
        id,
        title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : null,
        updatedAt,
      };
    })
    .filter((row): row is RecentActivitySummary['draftWorkItems'][number] => row !== null);
  mapped.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return mapped.slice(0, WORK_ITEM_LIMIT);
};

export interface UseQuickStartRecentActivityParams {
  nonprofitId: string | null | undefined;
  userId: string | null | undefined;
  enabled?: boolean;
}

export function useQuickStartRecentActivity(
  params: UseQuickStartRecentActivityParams,
): RecentActivitySummary {
  const { nonprofitId, userId, enabled = true } = params;
  const [summary, setSummary] = useState<RecentActivitySummary>(EMPTY_RECENT_ACTIVITY);
  const lastKey = useRef<string>('');

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setSummary(EMPTY_RECENT_ACTIVITY);
      return undefined;
    }
    const key = `${nonprofitId}::${userId ?? ''}`;
    if (key === lastKey.current) return undefined;
    lastKey.current = key;

    let cancelled = false;
    (async () => {
      try {
        const tasks: Array<Promise<unknown>> = [
          intelligenceApi.listWorkItems(nonprofitId, { status: 'draft', limit: WORK_ITEM_LIMIT }),
        ];
        if (userId) {
          tasks.push(intelligenceApi.listConversations(nonprofitId, userId, 'phil'));
        }
        const [workItemsRes, conversationsRes] = await Promise.all(tasks);
        if (cancelled) return;

        const workItems = normalizeWorkItems(
          workItemsRes && typeof workItemsRes === 'object'
            ? (workItemsRes as { data?: unknown }).data
            : null,
        );
        const conversations = normalizeConversations(
          conversationsRes && typeof conversationsRes === 'object'
            ? (conversationsRes as { data?: unknown }).data
            : null,
        );

        setSummary({
          recentConversations: conversations,
          draftWorkItems: workItems,
          fetchedAt: new Date().toISOString(),
        });
      } catch {
        if (cancelled) return;
        setSummary(EMPTY_RECENT_ACTIVITY);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, nonprofitId, userId]);

  return summary;
}

export const __testing = {
  normalizeConversations,
  normalizeWorkItems,
};
