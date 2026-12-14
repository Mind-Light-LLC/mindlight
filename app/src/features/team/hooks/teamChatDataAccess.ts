import api from '@api/client';
import { decryptMessages } from '@lib/chatCrypto';

export async function fetchTeamChannels(nonprofitId: string, userId: string) {
  if (!api.supabase || !nonprofitId || !userId) return [];

  try {
    await api.supabase.rpc('ensure_default_channel', {
      p_nonprofit_id: nonprofitId,
      p_user_id: userId,
    });
  } catch (err) {
    console.warn('ensure_default_channel RPC:', (err as Error).message);
  }

  const { data, error } = await api.supabase
    .from('team_channels')
    .select('*')
    .eq('nonprofit_id', nonprofitId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Failed to load channels:', error);
    return [];
  }
  return data || [];
}

export const TEAM_CHAT_PAGE_SIZE = 200;

export type TeamMessagesPage = {
  messages: Array<Record<string, unknown>>;
  hasMore: boolean;
};

/**
 * Newest page of channel messages (or the page before `before` when paging
 * back). Fetched newest-first so busy channels always surface the latest
 * messages, then reversed so callers render oldest → newest.
 */
export async function fetchTeamMessages(
  channelId: string,
  nonprofitId: string,
  opts: { before?: string } = {},
): Promise<TeamMessagesPage> {
  if (!api.supabase || !channelId) return { messages: [], hasMore: false };

  let query = api.supabase.from('team_messages').select('*').eq('channel_id', channelId);
  if (opts.before) query = query.lt('created_at', opts.before);

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(TEAM_CHAT_PAGE_SIZE);

  if (error) {
    console.error('Failed to load messages:', error);
    return { messages: [], hasMore: false };
  }

  const page = (data || []).slice().reverse();
  const messages = await decryptMessages(page, nonprofitId);
  return { messages, hasMore: page.length === TEAM_CHAT_PAGE_SIZE };
}

export async function fetchUnknownProfiles(
  userIds: string[],
  knownProfiles: Record<string, unknown>,
) {
  if (!api.supabase || userIds.length === 0) return {};
  const unknownIds = userIds.filter((id) => !knownProfiles[id]);
  if (unknownIds.length === 0) return {};

  const { data } = await api.supabase
    .from('profiles')
    .select('id, full_name, avatar_url, email')
    .in('id', unknownIds);

  const result: Record<
    string,
    { id: string; full_name?: string; avatar_url?: string; email?: string }
  > = {};
  (data || []).forEach((p) => {
    result[p.id] = p;
  });
  return result;
}
