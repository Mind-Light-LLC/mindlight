import { TEAM_CHAT_AGENTS, type TeamChatAgentKey } from '../constants/teamChatAgents';
import type { TeamSystemEvent, EntityChip } from './teamSystemEvents';

export type TeamMessageMeta = {
  reactions?: Record<string, string[]>;
  agent?: TeamChatAgentKey;
  edited?: boolean;
  /** Profile ids of teammates explicitly @mentioned in this message. */
  mentions?: string[];
  /** Typed activity-feed payload; present on `is_system` messages. */
  system?: TeamSystemEvent;
  /** Entity chips attached to a human message (grants, donors, tasks, ...). */
  chips?: EntityChip[];
};

export function parseMessageMeta(raw: unknown): TeamMessageMeta {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as TeamMessageMeta;
}

export function getMessageAgentKey(raw: unknown): TeamChatAgentKey | null {
  const meta = parseMessageMeta(raw);
  return meta.agent && meta.agent in TEAM_CHAT_AGENTS ? meta.agent : null;
}

export function toggleReactionInMeta(
  meta: TeamMessageMeta,
  emoji: string,
  actorId: string,
): TeamMessageMeta {
  const reactions = { ...(meta.reactions ?? {}) };
  const list = [...(reactions[emoji] ?? [])];
  const idx = list.indexOf(actorId);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(actorId);
  if (list.length === 0) delete reactions[emoji];
  else reactions[emoji] = list;
  return { ...meta, reactions };
}

export function userHasReacted(meta: TeamMessageMeta, emoji: string, userId: string): boolean {
  return (meta.reactions?.[emoji] ?? []).includes(userId);
}
