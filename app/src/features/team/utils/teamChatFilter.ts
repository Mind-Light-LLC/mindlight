/**
 * @module features/team/utils/teamChatFilter
 *
 * Lens over a channel timeline separating teammate conversation from Phil
 * interactions and automated activity rows. Classification is read-side only
 * (nothing changes how messages are written):
 *
 * - `phil`     — Phil agent replies (`message_meta.agent`), `phil_action`
 *                system rows, the "ran /skill" notices, and the human
 *                messages that @mention Phil (so Q&A pairs stay together).
 * - `activity` — typed `message_meta.system` rows (gifts, deadlines, ...).
 * - `team`     — everything a teammate said, plus plain conversation notices.
 *
 * `team` and `phil` intentionally overlap on human @phil messages: the filter
 * is a lens, not a partition, and a question to Phil is part of both stories.
 */
import { mentionsPhil } from './parseAgentMentions';
import { parseMessageMeta } from './teamMessageMeta';

export type TeamChatFilter = 'all' | 'team' | 'phil' | 'activity';

export const TEAM_CHAT_FILTERS: Array<{ key: TeamChatFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'team', label: 'Team' },
  { key: 'phil', label: 'Phil' },
  { key: 'activity', label: 'Activity' },
];

/** Loose row shape so both typed hook messages and raw DB rows can be filtered. */
export type FilterableChatMessage = {
  content?: unknown;
  is_system?: unknown;
  message_meta?: unknown;
};

/** Matches the skill-runner notice, e.g. "Dishant Pujara ran /list_recent_donations". */
const SLASH_RUN_NOTICE_RE = /\sran \/[\w-]+/;

function isActivityRow(msg: FilterableChatMessage): boolean {
  if (!msg.is_system) return false;
  const system = parseMessageMeta(msg.message_meta).system;
  return !!system && system.kind !== 'phil_action';
}

/** Rows that exist only because of Phil: agent replies, phil_action, slash notices. */
function isPhilOnlyRow(msg: FilterableChatMessage): boolean {
  const meta = parseMessageMeta(msg.message_meta);
  if (meta.agent) return true;
  if (!msg.is_system) return false;
  if (meta.system) return meta.system.kind === 'phil_action';
  return typeof msg.content === 'string' && SLASH_RUN_NOTICE_RE.test(msg.content);
}

function isPhilRelatedRow(msg: FilterableChatMessage): boolean {
  if (isPhilOnlyRow(msg)) return true;
  return !msg.is_system && typeof msg.content === 'string' && mentionsPhil(msg.content);
}

export function messageMatchesChatFilter(
  msg: FilterableChatMessage,
  filter: TeamChatFilter,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'activity':
      return isActivityRow(msg);
    case 'phil':
      return isPhilRelatedRow(msg);
    case 'team':
      return !isActivityRow(msg) && !isPhilOnlyRow(msg);
    default:
      return true;
  }
}

export const FILTERED_EMPTY_HINTS: Record<Exclude<TeamChatFilter, 'all'>, string> = {
  team: 'No teammate messages here yet.',
  phil: 'No Phil conversations in this channel yet.',
  activity: 'No activity updates in this channel yet.',
};

const FILTER_STORAGE_KEY = 'ml-team-chat-filter';
const VALID_FILTERS = new Set<string>(TEAM_CHAT_FILTERS.map((f) => f.key));

export function loadStoredChatFilter(): TeamChatFilter {
  if (typeof window === 'undefined') return 'all';
  try {
    const stored = window.localStorage.getItem(FILTER_STORAGE_KEY);
    return stored && VALID_FILTERS.has(stored) ? (stored as TeamChatFilter) : 'all';
  } catch {
    return 'all';
  }
}

export function storeChatFilter(filter: TeamChatFilter): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FILTER_STORAGE_KEY, filter);
  } catch {
    /* storage unavailable (private mode) — filter stays session-only */
  }
}
