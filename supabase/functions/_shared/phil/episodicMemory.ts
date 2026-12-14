/**
 * Episodic cross-chat memory, continuous SMS thread slicing, and Live Record >
 * Remembered Fact anti-stale selection for Phil (Edge / Deno runtime).
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export type EpisodeChannel = 'web' | 'sms';

export interface EpisodeCard {
  readonly id: string;
  readonly channel: EpisodeChannel;
  readonly domain: string;
  readonly topic: string;
  readonly decisionsMade: readonly string[];
  readonly openLoops: readonly string[];
  readonly entityIds: readonly string[];
  readonly entityTimestamps: Readonly<Record<string, string>>;
  readonly createdAtIso: string;
}

export interface SmsThreadSlice<T> {
  readonly activeWindow: readonly T[];
  readonly archivedSlice: readonly T[];
}

export interface SelectRelevantEpisodesInput {
  readonly episodes: readonly EpisodeCard[];
  readonly allowedDomains: readonly string[];
  readonly queryText: string;
  readonly activeEntityIds?: readonly string[];
  readonly liveEntityUpdatedAt?: Readonly<Record<string, string>>;
  readonly limit?: number;
  readonly excludeStale?: boolean;
}

export interface SelectedEpisode {
  readonly episode: EpisodeCard;
  readonly score: number;
  readonly matchedEntityIds: readonly string[];
  readonly staleEntityIds: readonly string[];
  readonly hasStaleEntities: boolean;
}

export const DEFAULT_SMS_ACTIVE_WINDOW = 12;
export const DEFAULT_EPISODE_LIMIT = 3;
export const MAX_EPISODE_PROMPT_CHARS = 920;

const STOPWORDS = new Set(
  'the and for with that this from are was were have has had our your how what when where about into can will not'.split(
    ' ',
  ),
);

const normalizeKey = (value: string): string => value.trim().toLowerCase();

function tokenize(text: string): readonly string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  const unique: string[] = [];
  for (const token of matches) {
    if (!STOPWORDS.has(token) && !unique.includes(token)) unique.push(token);
  }
  return unique;
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  if (maxChars <= 3) return clean.slice(0, Math.max(0, maxChars));
  return `${clean.slice(0, maxChars - 3).trimEnd()}...`;
}

/**
 * Splits a continuous SMS/iMessage thread into the freshest active window and
 * the older archived slice ready to fold into Episode Cards.
 */
export function sliceContinuousSmsThread<T>(
  messages: readonly T[],
  maxActiveMessages = DEFAULT_SMS_ACTIVE_WINDOW,
): SmsThreadSlice<T> {
  const safeMax = Number.isFinite(maxActiveMessages)
    ? Math.max(0, Math.floor(maxActiveMessages))
    : DEFAULT_SMS_ACTIVE_WINDOW;
  if (safeMax === 0) return { activeWindow: [], archivedSlice: [...messages] };
  if (messages.length <= safeMax) return { activeWindow: [...messages], archivedSlice: [] };
  const splitIndex = messages.length - safeMax;
  return {
    activeWindow: messages.slice(splitIndex),
    archivedSlice: messages.slice(0, splitIndex),
  };
}

function findStaleEntityIds(
  episode: EpisodeCard,
  liveEntityUpdatedAt: Readonly<Record<string, string>>,
): readonly string[] {
  const stale: string[] = [];
  for (const [entityId, rememberedIso] of Object.entries(episode.entityTimestamps)) {
    const liveIso = liveEntityUpdatedAt[entityId];
    if (!liveIso) continue;
    const rememberedMs = Date.parse(rememberedIso);
    const liveMs = Date.parse(liveIso);
    if (!Number.isNaN(rememberedMs) && !Number.isNaN(liveMs) && rememberedMs < liveMs) {
      stale.push(entityId);
    }
  }
  return stale;
}

/**
 * Selects compact, domain-scoped Episode Cards ranked by entity overlap and
 * keyword relevance, annotating (or excluding) episodes whose remembered entity
 * timestamps are older than live records.
 */
export function selectRelevantEpisodes(
  input: SelectRelevantEpisodesInput,
): readonly SelectedEpisode[] {
  const limit = input.limit ?? DEFAULT_EPISODE_LIMIT;
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : DEFAULT_EPISODE_LIMIT;
  if (safeLimit === 0 || input.episodes.length === 0 || input.allowedDomains.length === 0) {
    return [];
  }

  const domainSet = new Set(input.allowedDomains.map(normalizeKey).filter(Boolean));
  if (domainSet.size === 0) return [];

  const activeSet = new Set((input.activeEntityIds ?? []).map(normalizeKey).filter(Boolean));
  const liveUpdatedAt = input.liveEntityUpdatedAt ?? {};
  const queryTokens = tokenize(input.queryText);
  const hasRankingSignal = activeSet.size > 0 || queryTokens.length > 0;

  const scored: SelectedEpisode[] = [];
  for (const episode of input.episodes) {
    if (!domainSet.has(normalizeKey(episode.domain))) continue;
    const staleEntityIds = findStaleEntityIds(episode, liveUpdatedAt);
    if (input.excludeStale && staleEntityIds.length > 0) continue;

    const matchedEntityIds = episode.entityIds.filter((id) => activeSet.has(normalizeKey(id)));
    const topicLower = episode.topic.toLowerCase();
    const bodyLower =
      `${episode.domain} ${episode.topic} ${episode.decisionsMade.join(' ')} ${episode.openLoops.join(' ')}`.toLowerCase();

    let keywordScore = 0;
    for (const token of queryTokens) {
      if (bodyLower.includes(token)) keywordScore += topicLower.includes(token) ? 3 : 2;
    }

    const score = matchedEntityIds.length * 10 + keywordScore;
    if (hasRankingSignal && score === 0) continue;

    scored.push({
      episode,
      score,
      matchedEntityIds,
      staleEntityIds,
      hasStaleEntities: staleEntityIds.length > 0,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.staleEntityIds.length !== b.staleEntityIds.length) {
      return a.staleEntityIds.length - b.staleEntityIds.length;
    }
    const timeDiff = Date.parse(b.episode.createdAtIso) - Date.parse(a.episode.createdAtIso);
    return !Number.isNaN(timeDiff) && timeDiff !== 0
      ? timeDiff
      : a.episode.id.localeCompare(b.episode.id);
  });

  return scored.slice(0, safeLimit);
}

const joinCompact = (items: readonly string[]): string =>
  items
    .slice(0, 2)
    .map((item) => truncateText(item, 55))
    .join('; ');

/** Formats selected Episode Cards into a tight <= 250-token markdown summary. */
export function formatEpisodesForPrompt(selected: readonly SelectedEpisode[]): string {
  if (selected.length === 0) return '';

  const header = '### Prior Episodes (Live Record > Memory)';
  const lines: string[] = [header];
  let usedChars = header.length;

  for (const { episode, staleEntityIds } of selected) {
    const dateTag = episode.createdAtIso.slice(0, 10);
    const parts = [
      `- [${episode.channel}|${episode.domain}] ${truncateText(episode.topic, 56)} (${dateTag})`,
    ];
    if (staleEntityIds.length > 0) {
      parts.push(`[STALE: ${staleEntityIds.slice(0, 3).join(', ')} - verify live record]`);
    }
    if (episode.decisionsMade.length > 0)
      parts.push(`Decisions: ${joinCompact(episode.decisionsMade)}`);
    if (episode.openLoops.length > 0) parts.push(`Open: ${joinCompact(episode.openLoops)}`);

    const line = parts.join(' | ');
    const nextLength = usedChars + 1 + line.length;
    if (nextLength > MAX_EPISODE_PROMPT_CHARS) {
      const remaining = MAX_EPISODE_PROMPT_CHARS - usedChars - 1;
      if (remaining >= 24) lines.push(truncateText(line, remaining));
      break;
    }
    lines.push(line);
    usedChars = nextLength;
  }

  return lines.join('\n');
}
