import api from '@api/client';
import { encryptMessage } from '@lib/chatCrypto';
import { TEAM_CHAT_AGENTS } from '../constants/teamChatAgents';
import {
  parseMessageMeta,
  toggleReactionInMeta,
  type TeamMessageMeta,
} from '../utils/teamMessageMeta';
import type { EntityChip } from '../utils/teamSystemEvents';

type TeamMessageRow = {
  id: string;
  message_meta?: unknown;
};

export async function updateMessageMeta(
  messageId: string,
  meta: TeamMessageMeta,
): Promise<{ error: Error | null }> {
  if (!api.supabase) return { error: new Error('Supabase unavailable') };
  const { error } = await api.supabase
    .from('team_messages')
    .update({ message_meta: meta })
    .eq('id', messageId);
  return { error: error ? new Error(error.message) : null };
}

export async function toggleMessageReaction(
  message: TeamMessageRow,
  emoji: string,
  actorId: string,
): Promise<{ error: Error | null }> {
  const meta = toggleReactionInMeta(parseMessageMeta(message.message_meta), emoji, actorId);
  return updateMessageMeta(message.id, meta);
}

export async function addPhilReactionToMessage(message: TeamMessageRow): Promise<void> {
  const phil = TEAM_CHAT_AGENTS.phil;
  await toggleMessageReaction(message, phil.thinkingReaction, phil.reactionActorId);
}

export async function editTeamMessage(
  messageId: string,
  existingMeta: unknown,
  newContent: string,
  nonprofitId: string,
): Promise<{ error: Error | null }> {
  if (!api.supabase) return { error: new Error('Supabase unavailable') };
  const encrypted = await encryptMessage(newContent.trim(), nonprofitId);
  const meta = { ...parseMessageMeta(existingMeta), edited: true };
  const { error } = await api.supabase
    .from('team_messages')
    .update({ content: encrypted, message_meta: meta })
    .eq('id', messageId);
  return { error: error ? new Error(error.message) : null };
}

/** Post a plain, unencrypted system notice into a channel (activity line). */
export async function insertSystemChatNotice(
  channelId: string,
  nonprofitId: string,
  userId: string,
  text: string,
): Promise<{ error: Error | null }> {
  if (!api.supabase) return { error: new Error('Supabase unavailable') };
  const { error } = await api.supabase.from('team_messages').insert({
    channel_id: channelId,
    nonprofit_id: nonprofitId,
    user_id: userId,
    content: text,
    is_system: true,
  });
  return { error: error ? new Error(error.message) : null };
}

export async function deleteTeamMessageWithNotice(
  messageId: string,
  channelId: string,
  nonprofitId: string,
  userId: string,
  actorName: string,
): Promise<{ error: Error | null }> {
  if (!api.supabase) return { error: new Error('Supabase unavailable') };

  const { error: deleteError } = await api.supabase
    .from('team_messages')
    .delete()
    .eq('id', messageId);
  if (deleteError) return { error: new Error(deleteError.message) };

  return insertSystemChatNotice(channelId, nonprofitId, userId, `${actorName} removed a message`);
}

export async function insertAgentChatMessage(
  channelId: string,
  nonprofitId: string,
  userId: string,
  agentKey: keyof typeof TEAM_CHAT_AGENTS,
  plainText: string,
  chips: EntityChip[] = [],
): Promise<{ error: Error | null }> {
  if (!api.supabase || !plainText.trim())
    return { error: new Error('Cannot insert empty agent message') };
  const encrypted = await encryptMessage(plainText.trim(), nonprofitId);
  const meta: TeamMessageMeta = { agent: agentKey };
  if (chips.length > 0) meta.chips = chips;
  const { error } = await api.supabase.from('team_messages').insert({
    channel_id: channelId,
    nonprofit_id: nonprofitId,
    user_id: userId,
    content: encrypted,
    is_system: false,
    message_meta: meta,
  });
  return { error: error ? new Error(error.message) : null };
}
