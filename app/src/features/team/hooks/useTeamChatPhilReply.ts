import { intelligenceApi } from '@api';
import { TEAM_CHAT_AGENTS } from '../constants/teamChatAgents';
import { mentionsPhil } from '../utils/parseAgentMentions';
import { getMessageAgentKey } from '../utils/teamMessageMeta';
import { philCitationsToChips } from '../utils/philCitationChips';
import { addPhilReactionToMessage, insertAgentChatMessage } from './teamChatMessageOps';

export type TeamChatPlainMessage = {
  id: string;
  user_id: string;
  content?: string | null;
  is_system?: boolean | null;
  message_meta?: unknown;
};

type DispatchPhilReplyArgs = {
  prompt: string;
  messageId: string;
  channelId: string;
  nonprofitId: string;
  userId: string;
  messages: TeamChatPlainMessage[];
  userProfiles: Record<string, { full_name?: string | null }>;
};

export type PhilChannelReplyArgs = {
  prompt: string;
  /** One line of situation framing (who triggered Phil and how). */
  contextIntro: string;
  channelId: string;
  nonprofitId: string;
  userId: string;
  messages: TeamChatPlainMessage[];
  userProfiles: Record<string, { full_name?: string | null }>;
  clientDebugId: string;
};

function buildPhilHistory(
  messages: TeamChatPlainMessage[],
  userId: string,
  userProfiles: Record<string, { full_name?: string | null }>,
): Array<{ role: 'user' | 'assistant' | 'system'; content: string }> {
  return messages
    .filter((m) => !m.is_system && m.content?.trim())
    .slice(-15)
    .map((m) => {
      const agent = getMessageAgentKey(m.message_meta);
      if (agent) {
        return { role: 'assistant' as const, content: m.content!.trim() };
      }
      const name = userProfiles[m.user_id]?.full_name || 'Team member';
      const prefix = m.user_id === userId ? 'You' : name;
      return { role: 'user' as const, content: `${prefix}: ${m.content!.trim()}` };
    });
}

/**
 * Call Phil with chat-shaped framing and post the reply into the channel as
 * a Phil agent message (with citation chips). Shared by the @phil mention path
 * and the slash-skill runner.
 */
export async function postPhilChannelReply(args: PhilChannelReplyArgs): Promise<void> {
  const history = buildPhilHistory(args.messages, args.userId, args.userProfiles);
  const teamContext = [
    `[Team chat — channel ${args.channelId}] ${args.contextIntro}`,
    'Reply the way a sharp teammate would in chat, not like a report:',
    '- 1 to 3 short sentences. Only use bullets if you are genuinely listing, and cap at 3.',
    '- Lead with the answer. No preamble ("Honest answer", "Short version", "Based on"), no recap, no sign-off.',
    '- If data is missing, say it in one clause and move on. Do not pad or hedge.',
    '- Plain, warm, direct. Skip bold unless it marks one key number.',
  ].join('\n');

  const { envelope, error } = await intelligenceApi.philV3TextTurn({
    nonprofitId: args.nonprofitId,
    prompt: `${teamContext}\n\nUser message: ${args.prompt.trim()}`,
    history,
    conversationId: null,
    clientDebugId: args.clientDebugId,
  });

  if (error || !envelope?.message?.text?.trim()) {
    const fallback =
      error?.message ??
      (envelope?.status !== 'completed' ? envelope?.message?.text : null) ??
      'Phil could not respond right now. Try again from the Phil workspace.';
    await insertAgentChatMessage(
      args.channelId,
      args.nonprofitId,
      args.userId,
      TEAM_CHAT_AGENTS.phil.key,
      fallback,
    );
    return;
  }

  const chips = philCitationsToChips(envelope.message.evidence?.citations);
  await insertAgentChatMessage(
    args.channelId,
    args.nonprofitId,
    args.userId,
    TEAM_CHAT_AGENTS.phil.key,
    envelope.message.text.trim(),
    chips,
  );
}

/** React with 👀, call Phil, and post the inline reply. */
export async function dispatchPhilTeamChatReply(args: DispatchPhilReplyArgs): Promise<void> {
  if (!mentionsPhil(args.prompt)) return;

  await addPhilReactionToMessage({ id: args.messageId, message_meta: undefined });

  await postPhilChannelReply({
    prompt: args.prompt,
    contextIntro: 'A teammate @mentioned you in a live group chat.',
    channelId: args.channelId,
    nonprofitId: args.nonprofitId,
    userId: args.userId,
    messages: args.messages,
    userProfiles: args.userProfiles,
    clientDebugId: `team-chat-${args.messageId}`,
  });
}
