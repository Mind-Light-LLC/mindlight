/**
 * Active now tab rules with no React: when each door was last used, and the
 * conversations of the last hour grouped by person and conversation from the
 * turns the page has loaded. A read that has not answered never reads as "no
 * turns" (DR-006).
 */
import { HEALTH_CHECK_KIND, timeSpan, type ActivityRow } from './philPageActivity';
import { formatWhen } from './philPageModel';

/** What the per-door last-turn read has said so far. */
export type ChannelUsage =
  | { kind: 'loading' }
  | { kind: 'error' }
  /** The turn log's read policy hands this viewer nothing. */
  | { kind: 'restricted' }
  /** No read for it exists yet. */
  | { kind: 'unavailable' }
  | { kind: 'ready'; lastByChannel: Readonly<Record<string, string>> };

/** `phil_turns.channel` values behind each door tile (`buildDoors` ids). */
const DOOR_CHANNELS: Readonly<Record<string, readonly string[]>> = {
  workspace: ['web'],
  imessage: ['imessage'],
  text: ['sms', 'whatsapp', 'mms'],
};

const USAGE_LINES: Readonly<Record<Exclude<ChannelUsage['kind'], 'ready'>, string>> = {
  loading: 'Checking when it was last used',
  error: 'No data yet',
  restricted: 'Owners and admins see when it was last used',
  unavailable: 'No data yet',
};

/** "Last used 8:12 PM", "No turns yet", or why it is not known. */
export function doorLastUsed(doorId: string, usage: ChannelUsage, now: Date): string {
  if (usage.kind !== 'ready') return USAGE_LINES[usage.kind];
  const channels = DOOR_CHANNELS[doorId];
  if (!channels) return 'Last use is not recorded for this door';
  let latest: { iso: string; at: number } | null = null;
  for (const channel of channels) {
    const iso = usage.lastByChannel[channel];
    const at = typeof iso === 'string' ? Date.parse(iso) : Number.NaN;
    if (iso && Number.isFinite(at) && (!latest || at > latest.at)) latest = { iso, at };
  }
  return latest ? `Last used ${formatWhen(latest.iso, now)}` : 'No turns yet';
}

export const RECENT_WINDOW_MS = 60 * 60 * 1000;

export interface RecentConversation {
  key: string;
  who: string;
  door: string;
  span: string;
  turns: number;
  /** The newest turn, opened in Activity when the row is chosen. */
  openTurnId: string;
  summary: string;
}

/** "Answered 3 · Waiting on you 1": each label with its count, most first. */
export function summarizeLabels(rows: readonly ActivityRow[]): string {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.result.label, (counts.get(row.result.label) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => `${label} ${count}`)
    .join(' · ');
}

/** Loaded turns from the last hour, one entry per conversation, newest first. */
export function buildRecentConversations(
  rows: readonly ActivityRow[],
  now: Date,
): RecentConversation[] {
  const since = now.getTime() - RECENT_WINDOW_MS;
  const groups = new Map<string, ActivityRow[]>();
  for (const row of rows) {
    const at = Date.parse(row.createdAt);
    if (!Number.isFinite(at) || at < since || row.result.kind === HEALTH_CHECK_KIND) continue;
    groups.set(row.sessionKey, [...(groups.get(row.sessionKey) ?? []), row]);
  }
  const out: RecentConversation[] = [];
  for (const [key, list] of groups) {
    const newest = list[0];
    const oldest = list[list.length - 1];
    if (!newest || !oldest) continue;
    out.push({
      key,
      who: newest.who,
      door: newest.door,
      span: timeSpan(newest.createdAt, oldest.createdAt, now),
      turns: list.length,
      openTurnId: newest.id,
      summary: summarizeLabels(list),
    });
  }
  return out;
}

/** " The last conversation was at 8:12 PM through Workspace.", or "" with no turn. */
export function lastConversationLine(rows: readonly ActivityRow[], now: Date): string {
  const newest = rows.find((row) => row.result.kind !== HEALTH_CHECK_KIND);
  if (!newest) return '';
  const at = new Date(newest.createdAt);
  if (Number.isNaN(at.getTime())) return '';
  const when = formatWhen(newest.createdAt, now);
  const prefix = at.toDateString() === now.toDateString() ? 'at' : 'on';
  return ` The last conversation was ${prefix} ${when} through ${newest.door}.`;
}
