/**
 * Multi-beat `send_to_user` delivery normalization (Edge / Deno, pure).
 *
 * Preserves discrete `send_to_user` calls as ordered UI beats while clamping
 * turns to `MAX_BEATS_PER_TURN` by merging middle prose beats so the opening
 * beat and final handoff beat stay intact.
 *
 * No I/O, no `any`, no em dashes.
 */

import type { PhilV3Block } from '../philV3/blocks.io.ts';
import type { PhilV3Citation } from '../philV3/citation.ts';
import type { VerifyTurnDropStats } from '../philV3/agent/verifyTurn.ts';
import type { SendExpects, SendToUserMessage } from '../philV3/sendToUser/types.ts';

export const MAX_BEATS_PER_TURN = 10 as const;

export const BEAT_NEAR_DUPLICATE_JACCARD_THRESHOLD = 0.62 as const;

const MULTI_TOPIC_SPLIT_MIN_CHARS = 120 as const;
const DRAFT_SUBJECT_RE = /^(?:\*\*)?subject(?:\*\*)?\s*:/im;
const DRAFT_SALUTATION_RE = /^(?:dear|hi|hello|greetings)\s+[^,\n:]{1,60}[,:]/im;
const DRAFT_SIGNOFF_RE =
  /\b(?:sincerely|warmly|best\s+regards|kind\s+regards|with\s+gratitude|with\s+thanks|respectfully)\b/i;
const MARKDOWN_PIPE_TABLE_RE = /^\|.+\|\s*\n\|[\s:|-]+\|/m;
const SHORT_HEADING_ONLY_RE = /^(?:#{1,4}\s+.+|\*\*[^*\n]{1,48}\*\*:?|[A-Z][^\n]{1,44}:)$/;

/** Drop a trailing colon lead-in whose list cite-or-strip already removed. */
export function stripDanglingColonLeadIn(text: string): string {
  let current = text.trim();
  while (current.length > 0) {
    const next = current
      .replace(/(?:\n+|[ \t]+)[A-Z][^.?!\n]{4,140}:\s*$/, '')
      .replace(/^[A-Z][^.?!\n]{4,140}:\s*$/, '')
      .trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Split a multi-paragraph (> 120 chars), non-draft, non-table beat into
 * discrete topic-scoped bubbles (up to `MAX_BEATS_PER_TURN`). Preserves email
 * drafts (`Subject:` or greeting + sign-off) and markdown pipe tables intact.
 */
export function splitMultiTopicBeatText(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= MULTI_TOPIC_SPLIT_MIN_CHARS) return trimmed ? [trimmed] : [];
  if (DRAFT_SUBJECT_RE.test(trimmed)) return [trimmed];
  if (DRAFT_SALUTATION_RE.test(trimmed) && DRAFT_SIGNOFF_RE.test(trimmed)) return [trimmed];
  if (MARKDOWN_PIPE_TABLE_RE.test(trimmed)) return [trimmed];

  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (paragraphs.length < 2) return [trimmed];

  // Keep short standalone headings attached to the paragraph they introduce.
  const grouped: string[] = [];
  for (let i = 0; i < paragraphs.length; i += 1) {
    const part = paragraphs[i]!;
    if (SHORT_HEADING_ONLY_RE.test(part) && part.length <= 56 && i + 1 < paragraphs.length) {
      grouped.push(`${part}\n\n${paragraphs[i + 1]!}`);
      i += 1;
      continue;
    }
    grouped.push(part);
  }
  if (grouped.length < 2) return [trimmed];
  if (grouped.length <= MAX_BEATS_PER_TURN) return grouped;
  return [
    ...grouped.slice(0, MAX_BEATS_PER_TURN - 2),
    grouped.slice(MAX_BEATS_PER_TURN - 2, grouped.length - 1).join('\n\n'),
    grouped[grouped.length - 1]!,
  ];
}

export type PhilDeliveryBeatKind = 'conversational' | 'finding' | 'artifact_handoff';

export interface PhilDeliveryBeat {
  readonly index: number;
  readonly kind: PhilDeliveryBeatKind;
  readonly text: string;
  readonly blocks: readonly PhilV3Block[];
  readonly citations: readonly PhilV3Citation[];
  readonly expects: SendExpects;
  readonly workItemId: string | null;
}

export interface DeliveryBeatSource {
  readonly message: {
    readonly text: string;
    readonly blocks: readonly PhilV3Block[];
    readonly expects: SendExpects;
    readonly workItemId: string | null;
  };
  readonly citations: readonly PhilV3Citation[];
}

interface RawBeat {
  readonly text: string;
  readonly blocks: readonly PhilV3Block[];
  readonly citations: readonly PhilV3Citation[];
  readonly expects: SendExpects;
  readonly workItemId: string | null;
}

export function dedupeCitations(list: readonly PhilV3Citation[]): PhilV3Citation[] {
  const seen = new Set<string>();
  const out: PhilV3Citation[] = [];
  for (const item of list) {
    const key = JSON.stringify(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function emptyDropStats(): VerifyTurnDropStats {
  return {
    sentencesIn: 0,
    sentencesKept: 0,
    droppedUnresolved: 0,
    droppedUnstagedAction: 0,
    droppedNotInSource: 0,
    droppedForLength: 0,
    keptByBlockAttribution: 0,
    keptUncited: 0,
    stripRatio: 0,
    droppedMarkers: [],
  };
}

export function mergeDropStats(
  a: VerifyTurnDropStats,
  b: VerifyTurnDropStats,
): VerifyTurnDropStats {
  const sentencesIn = a.sentencesIn + b.sentencesIn;
  const sentencesKept = a.sentencesKept + b.sentencesKept;
  return {
    sentencesIn,
    sentencesKept,
    droppedUnresolved: a.droppedUnresolved + b.droppedUnresolved,
    droppedUnstagedAction: a.droppedUnstagedAction + b.droppedUnstagedAction,
    droppedNotInSource: a.droppedNotInSource + b.droppedNotInSource,
    droppedForLength: a.droppedForLength + b.droppedForLength,
    keptByBlockAttribution: a.keptByBlockAttribution + b.keptByBlockAttribution,
    keptUncited: a.keptUncited + b.keptUncited,
    stripRatio: sentencesIn === 0 ? 0 : (sentencesIn - sentencesKept) / sentencesIn,
    droppedMarkers: [...a.droppedMarkers, ...b.droppedMarkers].slice(0, 10),
  };
}

function classifyBeat(
  index: number,
  blocks: readonly PhilV3Block[],
  expects: SendExpects,
  workItemId: string | null,
): PhilDeliveryBeatKind {
  if (blocks.length > 0 || workItemId !== null || expects !== 'none') {
    return 'artifact_handoff';
  }
  if (index === 0) {
    return 'conversational';
  }
  return 'finding';
}

function mergeRawBeats(group: readonly RawBeat[]): RawBeat {
  const text = group
    .map((beat) => beat.text.trim())
    .filter((part) => part.length > 0)
    .join('\n\n');
  const blocks: PhilV3Block[] = [];
  const citations: PhilV3Citation[] = [];
  let expects: SendExpects = 'none';
  let workItemId: string | null = null;

  for (const beat of group) {
    blocks.push(...beat.blocks);
    citations.push(...beat.citations);
    if (beat.expects !== 'none') expects = beat.expects;
    if (beat.workItemId !== null) workItemId = beat.workItemId;
  }

  return {
    text,
    blocks,
    citations: dedupeCitations(citations),
    expects,
    workItemId,
  };
}

function toRawBeat(delivery: DeliveryBeatSource): RawBeat {
  return {
    text: delivery.message.text.trim(),
    blocks: [...delivery.message.blocks],
    citations: dedupeCitations(delivery.citations),
    expects: delivery.message.expects,
    workItemId: delivery.message.workItemId,
  };
}

function tokenizeForSimilarity(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  if (!normalized) return new Set();
  return new Set(normalized.split(/\s+/).filter((token) => token.length > 0));
}

/**
 * Compute Jaccard similarity between normalized token sets of two beat texts.
 * Returns 1 for identical non-empty normalized strings, 0 when either is empty.
 */
export function beatTextJaccardSimilarity(a: string, b: string): number {
  const tokensA = tokenizeForSimilarity(a);
  const tokensB = tokenizeForSimilarity(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * True when two consecutive beats have near-duplicate prose (Jaccard >= 0.62)
 * and do not point at two distinct staged work items. A post-tool revision that
 * adds `expects` (such as `choice`) or blocks while keeping near-identical
 * prose is folded into its predecessor so the user never sees both drafts.
 */
export function isConsecutiveNearDuplicateBeat(
  previous: DeliveryBeatSource,
  next: DeliveryBeatSource,
): boolean {
  if (next.message.text.trim().length === 0) return false;
  if (
    previous.message.workItemId !== null &&
    next.message.workItemId !== null &&
    previous.message.workItemId !== next.message.workItemId
  ) {
    return false;
  }
  return (
    beatTextJaccardSimilarity(previous.message.text, next.message.text) >=
    BEAT_NEAR_DUPLICATE_JACCARD_THRESHOLD
  );
}

/**
 * Fold a near-duplicate delivery into its predecessor without losing metadata.
 * Prefers the later (`next`) prose whenever it retains at least half the
 * predecessor's trimmed length so a post-tool revision that removed an
 * unverified sentence replaces the earlier draft instead of keeping it.
 */
export function mergeDuplicateDelivery(
  prev: DeliveryBeatSource,
  next: DeliveryBeatSource,
): DeliveryBeatSource {
  const prevTrimmed = prev.message.text.trim();
  const nextTrimmed = next.message.text.trim();
  const preferNextText = nextTrimmed.length > 0 && nextTrimmed.length >= prevTrimmed.length * 0.5;
  return {
    message: {
      text: preferNextText ? next.message.text : prev.message.text,
      blocks: [...prev.message.blocks, ...next.message.blocks],
      expects: next.message.expects !== 'none' ? next.message.expects : prev.message.expects,
      workItemId: next.message.workItemId ?? prev.message.workItemId,
    },
    citations: dedupeCitations([...prev.citations, ...next.citations]),
  };
}

const META_PAREN_FILLER_RE =
  /^\s*[\(\[]\s*(?:message\s+(?:delivered|sent)|delivered|sent|done|complete|turn\s+complete|no\s+further\s+message(?:\s+needed)?)\s*[\.\!]?\s*[\)\]]\s*$/i;
const META_SENTENCE_FILLER_RE =
  /^(?:(?:message|reply|response|update|note|that|it)\s+(?:has\s+been\s+|was\s+|is\s+)?(?:delivered|sent)(?:\s+(?:over|along|to\s+you|now|already))?|(?:that(?:'s|\s+has)|it(?:'s|\s+has))\s+been\s+(?:delivered|sent)(?:\s+(?:over|to\s+you|now|already))?|(?:i(?:'ve|\s+have)?\s+|just\s+|already\s+)?(?:sent|delivered)\s+(?:that|it|this|the\s+(?:message|reply|response|update|details|summary|answer))(?:\s+(?:over|along|through|to\s+you|now|already))?|(?:all\s+)?(?:sent|delivered))[\.\!]?$/i;
const DANGLING_CHOICE_PROMPT_RE =
  /^(?:so,?\s+)?which(?:\s+(?:one|option|approach|path|of\s+(?:these|those)))?\s+(?:would\s+you\s+(?:prefer|like(?:\s+to\s+(?:do|go\s+with|start\s+with))?)|do\s+you\s+prefer)\??$/i;

export function isMetaNarrationFiller(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 90) return false;
  return META_PAREN_FILLER_RE.test(trimmed) || META_SENTENCE_FILLER_RE.test(trimmed);
}

export function isDanglingChoicePrompt(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 100) return false;
  return DANGLING_CHOICE_PROMPT_RE.test(trimmed);
}

export function isExplicitSendContinue(rawArgs: unknown): boolean {
  return (
    rawArgs !== null &&
    typeof rawArgs === 'object' &&
    !Array.isArray(rawArgs) &&
    (rawArgs as Record<string, unknown>).ends_turn === false
  );
}

/**
 * Build per-bubble `SendToUserMessage` payloads when `send_to_user` carried 2+
 * verified bubble texts. Only the final bubble carries blocks, expectations,
 * choices, workItemId, secureInput, and `endsTurn`.
 */
export function buildBubbleSendMessages(
  base: SendToUserMessage,
  verifiedTexts: readonly string[],
  verifiedBlocks: readonly PhilV3Block[],
): SendToUserMessage[] {
  return verifiedTexts.map((text, idx) =>
    idx === verifiedTexts.length - 1
      ? { ...base, text, blocks: [...verifiedBlocks] }
      : {
          ...base,
          text,
          blocks: [],
          expects: 'none',
          choices: null,
          workItemId: null,
          secureInput: null,
          endsTurn: false,
        },
  );
}

/** Convert a single `send_to_user` delivery at a known 0-based index into a UI beat. */
export function buildSingleDeliveryBeat(
  delivery: DeliveryBeatSource,
  index: number,
): PhilDeliveryBeat {
  const raw = toRawBeat(delivery);
  return {
    index,
    kind: classifyBeat(index, raw.blocks, raw.expects, raw.workItemId),
    text: raw.text,
    blocks: raw.blocks,
    citations: raw.citations,
    expects: raw.expects,
    workItemId: raw.workItemId,
  };
}

/**
 * Convert a single `send_to_user` delivery into 1+ ordered live streaming UI
 * beats starting at `startIndex`, splitting multi-paragraph prose so live
 * streaming matches turn-end `buildDeliveryBeats`.
 */
export function buildStreamingDeliveryBeats(
  delivery: DeliveryBeatSource,
  startIndex: number,
): PhilDeliveryBeat[] {
  const parts = splitMultiTopicBeatText(delivery.message.text);
  if (parts.length < 2) {
    return startIndex < MAX_BEATS_PER_TURN ? [buildSingleDeliveryBeat(delivery, startIndex)] : [];
  }
  const raw = toRawBeat(delivery);
  const out: PhilDeliveryBeat[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const idx = startIndex + i;
    if (idx >= MAX_BEATS_PER_TURN) break;
    const isLast = i === parts.length - 1;
    out.push({
      index: idx,
      kind: isLast
        ? classifyBeat(idx, raw.blocks, raw.expects, raw.workItemId)
        : classifyBeat(idx, [], 'none', null),
      text: parts[i]!,
      blocks: isLast ? raw.blocks : [],
      citations: isLast ? raw.citations : [],
      expects: isLast ? raw.expects : 'none',
      workItemId: isLast ? raw.workItemId : null,
    });
  }
  return out;
}

/**
 * Convert ordered `send_to_user` deliveries into bounded UI delivery beats.
 * Collapses consecutive near-duplicate prose beats (Jaccard >= 0.62), keeping
 * the longer text and merging blocks, citations, expects, and workItemId so no
 * metadata is lost. When more than `MAX_BEATS_PER_TURN` deliveries remain, the
 * leading beats and final beat stay separate and excess middle beats merge.
 */
export function buildDeliveryBeats(deliveries: readonly DeliveryBeatSource[]): PhilDeliveryBeat[] {
  if (deliveries.length === 0) return [];

  const deduped: DeliveryBeatSource[] = [];
  for (const delivery of deliveries) {
    const prev = deduped[deduped.length - 1];
    if (prev && isConsecutiveNearDuplicateBeat(prev, delivery)) {
      deduped[deduped.length - 1] = mergeDuplicateDelivery(prev, delivery);
      continue;
    }
    deduped.push(delivery);
  }

  const baseRaw = deduped.map(toRawBeat);
  const raw: RawBeat[] =
    baseRaw.length === 1
      ? (() => {
          const only = baseRaw[0]!;
          const parts = splitMultiTopicBeatText(only.text);
          if (parts.length < 2) return baseRaw;
          return parts.map((part, idx) =>
            idx === parts.length - 1
              ? { ...only, text: part }
              : { text: part, blocks: [], citations: [], expects: 'none', workItemId: null },
          );
        })()
      : baseRaw;
  const clamped: RawBeat[] =
    raw.length <= MAX_BEATS_PER_TURN
      ? raw
      : [
          ...raw.slice(0, MAX_BEATS_PER_TURN - 2),
          mergeRawBeats(raw.slice(MAX_BEATS_PER_TURN - 2, raw.length - 1)),
          raw[raw.length - 1]!,
        ];

  return clamped.map((beat, index) => {
    const isFinalBeat = index === clamped.length - 1;
    const isPlainProseBeat =
      beat.blocks.length === 0 && beat.expects === 'none' && beat.workItemId === null;
    const text =
      isFinalBeat && isPlainProseBeat
        ? stripDanglingColonLeadIn(beat.text) || beat.text
        : beat.text;
    return {
      index,
      kind: classifyBeat(index, beat.blocks, beat.expects, beat.workItemId),
      text,
      blocks: beat.blocks,
      citations: beat.citations,
      expects: beat.expects,
      workItemId: beat.workItemId,
    };
  });
}
