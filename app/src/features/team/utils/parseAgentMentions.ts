import { TEAM_CHAT_AGENTS, type TeamChatAgentKey } from '../constants/teamChatAgents';

const MENTION_PATTERN = /@(\w+)/gi;

/** Detect @phil (and other configured agents) in message text. */
export function parseAgentMentions(text: string): TeamChatAgentKey[] {
  if (!text?.trim()) return [];
  const found = new Set<TeamChatAgentKey>();
  let match: RegExpExecArray | null;
  const pattern = new RegExp(MENTION_PATTERN.source, 'gi');
  while ((match = pattern.exec(text)) !== null) {
    const key = match[1].toLowerCase() as TeamChatAgentKey;
    if (key in TEAM_CHAT_AGENTS) found.add(key);
  }
  return [...found];
}

export function mentionsPhil(text: string): boolean {
  return parseAgentMentions(text).includes('phil');
}
