import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { intelligenceApi } from '@api';

export const TURN_CHANNELS = ['imessage', 'sms', 'whatsapp'] as const;
export type TurnChannel = (typeof TURN_CHANNELS)[number];

export interface ChannelTurn {
  role: 'user' | 'assistant';
  channel: TurnChannel;
  at: string | null;
}

function isTurnChannel(value: unknown): value is TurnChannel {
  return typeof value === 'string' && (TURN_CHANNELS as readonly string[]).includes(value);
}

export function readTurnChannel(message: unknown): TurnChannel | null {
  if (!message || typeof message !== 'object') return null;
  const channel = (message as { channel?: unknown }).channel;
  return isTurnChannel(channel) ? channel : null;
}

/**
 * The doors a conversation with Phil comes through. Slack has no gateway yet:
 * it shows only once a stored turn carries `channel: 'slack'`.
 */
export const CONVERSATION_DOORS = ['workspace', 'text', 'slack'] as const;
export type ConversationDoor = (typeof CONVERSATION_DOORS)[number];

/**
 * Which doors a thread's person turns came through, in a fixed order. A turn
 * marked with a text channel came by text and one marked `slack` from Slack;
 * an unmarked turn was typed in the workspace. A thread with no person turn yet
 * was opened in the workspace, so it reads as one.
 */
export function readConversationDoors(messages: readonly unknown[]): ConversationDoor[] {
  const seen = new Set<ConversationDoor>();
  for (const message of messages) {
    if (!message || typeof message !== 'object') continue;
    const record = message as { role?: unknown; channel?: unknown };
    if (record.role !== 'user') continue;
    if (readTurnChannel(message)) seen.add('text');
    else if (record.channel === 'slack') seen.add('slack');
    else seen.add('workspace');
  }
  if (seen.size === 0) seen.add('workspace');
  return CONVERSATION_DOORS.filter((door) => seen.has(door));
}

export interface ConversationIndexEntry {
  doors: ConversationDoor[];
  /** Every turn's words, lowercased once, so search can match people and records named inside. */
  text: string;
}

function searchableText(messages: readonly unknown[]): string {
  const parts: string[] = [];
  for (const message of messages) {
    if (!message || typeof message !== 'object') continue;
    const content = (message as { content?: unknown }).content;
    if (typeof content === 'string' && content) parts.push(content);
  }
  return parts.join('\n').toLowerCase();
}

/** One entry per stored thread, keyed by id; rows without an id are skipped. */
export function buildConversationIndex(
  rows: readonly unknown[],
): Record<string, ConversationIndexEntry> {
  const index: Record<string, ConversationIndexEntry> = {};
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const { id, messages } = row as { id?: unknown; messages?: unknown };
    if (typeof id !== 'string' || !id) continue;
    const list = Array.isArray(messages) ? (messages as unknown[]) : [];
    index[id] = { doors: readConversationDoors(list), text: searchableText(list) };
  }
  return index;
}

export function listChannelTurns(messages: readonly unknown[]): ChannelTurn[] {
  const turns: ChannelTurn[] = [];
  for (const message of messages) {
    const channel = readTurnChannel(message);
    if (!channel) continue;
    const record = message as { role?: unknown; timestamp?: unknown };
    const role = record.role === 'assistant' ? 'assistant' : record.role === 'user' ? 'user' : null;
    if (!role) continue;
    const at = typeof record.timestamp === 'string' ? record.timestamp : null;
    turns.push({ role, channel, at });
  }
  return turns;
}

export interface IphoneProvenance {
  sentByText: number;
  sentByTextToday: number;
  lastTextAt: string | null;
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function summarizeIphoneProvenance(
  messages: readonly unknown[],
  now: Date = new Date(),
): IphoneProvenance {
  const texted = listChannelTurns(messages).filter(
    (turn) => turn.channel === 'imessage' && turn.role === 'user',
  );
  let sentByTextToday = 0;
  let lastTextAt: string | null = null;
  for (const turn of texted) {
    if (!turn.at) continue;
    const at = new Date(turn.at);
    if (Number.isNaN(at.getTime())) continue;
    if (sameLocalDay(at, now)) sentByTextToday += 1;
    if (!lastTextAt || at.getTime() > new Date(lastTextAt).getTime()) lastTextAt = turn.at;
  }
  return { sentByText: texted.length, sentByTextToday, lastTextAt };
}

export function formatClockTime(iso: string | null): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export interface ConversationProvenanceState {
  provenance: IphoneProvenance | null;
  loading: boolean;
  error: boolean;
}

export function conversationProvenanceQueryKey(conversationId: string) {
  return ['phil', 'conversation', conversationId, 'channelProvenance'] as const;
}

export function useConversationProvenance(
  conversationId: string | null,
): ConversationProvenanceState {
  const id = conversationId ?? '';
  const query = useQuery({
    queryKey: conversationProvenanceQueryKey(id),
    queryFn: async () => {
      const result = await intelligenceApi.getConversationById(id);
      if (result.error) throw result.error;
      const messages = result.data?.messages;
      return Array.isArray(messages) ? (messages as unknown[]) : [];
    },
    enabled: id.length > 0,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  return useMemo(
    () => ({
      provenance: id && query.data ? summarizeIphoneProvenance(query.data) : null,
      loading: id.length > 0 && query.isLoading,
      error: query.isError,
    }),
    [id, query.data, query.isLoading, query.isError],
  );
}

export interface ConversationIndexState {
  /** Null until the person's threads have been read (or when there is nobody to read for). */
  index: Record<string, ConversationIndexEntry> | null;
  loading: boolean;
  error: boolean;
  refetch: () => void;
}

export function conversationIndexQueryKey(nonprofitId: string, userId: string) {
  return ['phil', 'conversationIndex', nonprofitId, userId] as const;
}

/**
 * The doors and searchable words of every thread this seat can see, read once
 * per open of the Chats history. The shared conversation list carries titles
 * and previews only, so the turns are read here, through the same list call.
 */
export function useConversationIndex(
  nonprofitId: string | null,
  userId: string | null,
): ConversationIndexState {
  const npId = nonprofitId ?? '';
  const uid = userId ?? '';
  const enabled = npId.length > 0 && uid.length > 0;
  const query = useQuery({
    queryKey: conversationIndexQueryKey(npId, uid),
    queryFn: async () => {
      const result = await intelligenceApi.listConversations(npId, uid, 'phil');
      if (result.error) throw result.error;
      return buildConversationIndex(Array.isArray(result.data) ? result.data : []);
    },
    enabled,
    staleTime: 30_000,
  });
  const { refetch } = query;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return useMemo(
    () => ({
      index: enabled && query.data ? query.data : null,
      loading: enabled && query.isLoading,
      error: query.isError,
      refetch: retry,
    }),
    [enabled, query.data, query.isLoading, query.isError, retry],
  );
}
