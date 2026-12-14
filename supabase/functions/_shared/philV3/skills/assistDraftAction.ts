/**
 * Pure prose-streaming, capability-check, and verification-telemetry helpers
 * extracted from `assist.ts` so `assist.ts` stays comfortably below the 400-line
 * modularity ceiling.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import { projectTaskActionsToCards } from '../../lam/lamTaskActionCardProjection.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { stageGovernedDraftCard } from '../../phil/draftCardStaging.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block, PhilV3Card, PhilV3VerifyStats } from '../envelope.ts';
import type { AwareTurnResult, StreamedBlockSink, VerifyTurnResult } from '../mod.ts';
import type { EnvGetter } from '../providers/routing.ts';
import { classifyAssistTurn } from './assistAnswerability.io.ts';

export const PHIL_PROJECT_LAM_CARDS_FLAG = 'PHIL_PROJECT_LAM_CARDS' as const;

export function isLamCardProjectionEnabled(env: EnvGetter = Deno.env.get): boolean {
  const raw = env(PHIL_PROJECT_LAM_CARDS_FLAG)?.trim().toLowerCase();
  return raw !== '0' && raw !== 'false';
}

export function resolveCarriedOrProjectedCards(
  carriedCards: readonly PhilV3Card[],
  stagedActions: readonly TaskActionV1[],
  citations: readonly PhilV3Citation[],
  env: EnvGetter = Deno.env.get,
): readonly PhilV3Card[] {
  if (carriedCards.length > 0) return carriedCards;
  if (stagedActions.length === 0 || !isLamCardProjectionEnabled(env)) return [];
  return projectTaskActionsToCards(stagedActions, citations);
}

export function cardBlocksForEnvelope(
  carriedBlocks: readonly PhilV3Block[],
  resolvedCards: readonly PhilV3Card[],
): readonly PhilV3Block[] {
  if (carriedBlocks.length > 0) return carriedBlocks;
  return resolvedCards.map((card) => ({ kind: 'card' as const, card }));
}

export interface AssistDraftArtifactsInput {
  readonly question: string;
  readonly answerText: string;
  readonly citations: readonly PhilV3Citation[];
  readonly resolvedCards: readonly PhilV3Card[];
  readonly existingDraftAction: Record<string, unknown> | null;
  readonly idPrefix: string;
  readonly nonprofitId?: string | null;
  readonly isDonorPortal: boolean;
}

export interface AssistDraftArtifactsResult {
  readonly draftAction: Record<string, unknown> | null;
  readonly cards: readonly PhilV3Card[];
}

/**
 * Resolve the final `draftAction` and `cards` for an assist turn, staging a
 * governed draft review card on drafting turns without overwriting concrete
 * staged proposals or triggering on non-drafting Q&A.
 */
export function resolveAssistDraftArtifacts(
  input: AssistDraftArtifactsInput,
): AssistDraftArtifactsResult {
  if (!input.isDonorPortal) {
    const staged = stageGovernedDraftCard({
      question: input.question,
      answerText: input.answerText,
      citations: input.citations,
      carriedCards: input.resolvedCards,
      existingDraftAction: input.existingDraftAction,
      idPrefix: input.idPrefix,
      fallbackNonprofitId: input.nonprofitId,
    });
    if (staged) {
      return {
        draftAction: staged.draftAction,
        cards: staged.card ? [...input.resolvedCards, staged.card] : input.resolvedCards,
      };
    }
  }
  return {
    draftAction:
      input.existingDraftAction ??
      (input.citations.length > 0 ? { citedCount: input.citations.length } : null),
    cards: input.resolvedCards,
  };
}

/**
 * Soft cap for one streamed prose `block_delta` segment. A long verified answer is
 * flushed as MANY segments under this length instead of one >200-char end-snap dump,
 * so the client block-stagger animates on real segment timing.
 */
const PROSE_SEGMENT_MAX = 180;

/**
 * Split verified prose into ordered, non-empty segments whose concatenation equals
 * the input byte for byte. Pure, never throws.
 */
export function segmentProseForStream(text: string): string[] {
  if (text.length === 0) return [];
  const coarse = text.match(/[^]*?(?:\n\n|[.!?](?=\s|$)|$)/g)?.filter((s) => s.length > 0) ?? [
    text,
  ];
  const segments: string[] = [];
  for (const piece of coarse) {
    if (piece.length <= PROSE_SEGMENT_MAX) {
      segments.push(piece);
      continue;
    }
    for (let i = 0; i < piece.length; i += PROSE_SEGMENT_MAX) {
      segments.push(piece.slice(i, i + PROSE_SEGMENT_MAX));
    }
  }
  return segments.length > 0 ? segments : [text];
}

/**
 * Flush a completed prose block incrementally: one `start`, one `delta` per prose
 * segment, one `end`.
 */
export function emitProseBlock(
  onBlockEvent: StreamedBlockSink | undefined,
  index: number,
  markdown: string,
): void {
  if (!onBlockEvent) return;
  onBlockEvent({ phase: 'start', index, kind: 'prose' });
  for (const segment of segmentProseForStream(markdown)) {
    onBlockEvent({ phase: 'delta', index, delta: segment });
  }
  onBlockEvent({ phase: 'end', index });
}

const CAPABILITY_QUESTION_RE =
  /\b(?:what (?:can|could|would|will) you (?:do|help)|how (?:can|could|would) you help|what do you do|who are you|what are you|how do you work|help me get started)\b/i;

export function isCapabilityQuestion(question: string): boolean {
  return classifyAssistTurn(question) === 'capability' && CAPABILITY_QUESTION_RE.test(question);
}

/** sha256 (hex) and length of an answer, so telemetry can carry it without the words. */
export async function digestAnswer(text: string): Promise<{ sha256: string; chars: number }> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return { sha256, chars: text.length };
}

/** Build a VerifyTurnResult from already-verified `send_to_user` turn metadata. */
export function verifiedResultFromSendToUser(
  text: string,
  sendToUser: NonNullable<AwareTurnResult['sendToUser']>,
): VerifyTurnResult {
  const seen = new Set<string>();
  const citations: PhilV3Citation[] = [];
  const rawCitations =
    sendToUser.deliveries && sendToUser.deliveries.length > 0
      ? sendToUser.deliveries.flatMap((d) => d.citations)
      : sendToUser.citations;
  for (const item of rawCitations) {
    const key = JSON.stringify(item);
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push(item);
  }
  const d = sendToUser.dropped;
  return {
    text: text.trim(),
    citations,
    assertedClaims: citations.length > 0 ? ['grounded_answer'] : [],
    dropped: {
      sentencesIn: d?.sentencesIn ?? 0,
      sentencesKept: d?.sentencesKept ?? 0,
      droppedUnresolved: d?.droppedUnresolved ?? 0,
      droppedUnstagedAction: d?.droppedUnstagedAction ?? 0,
      droppedNotInSource: d?.droppedNotInSource ?? 0,
      droppedForLength: d?.droppedForLength ?? 0,
      keptByBlockAttribution: d?.keptByBlockAttribution ?? 0,
      keptUncited: d?.keptUncited ?? 0,
      stripRatio: d?.stripRatio ?? 0,
      droppedMarkers: Array.isArray(d?.droppedMarkers) ? d.droppedMarkers : [],
    },
  };
}

/** The verifier's drop stats plus the pre-verification digest, in the envelope's shape. */
export function verifyStatsOf(
  dropped: VerifyTurnResult['dropped'],
  rawAnswer: { sha256: string; chars: number },
): PhilV3VerifyStats {
  return {
    sentencesIn: dropped.sentencesIn,
    sentencesKept: dropped.sentencesKept,
    droppedUnresolved: dropped.droppedUnresolved,
    droppedUnstagedAction: dropped.droppedUnstagedAction,
    droppedForLength: dropped.droppedForLength,
    keptByBlockAttribution: dropped.keptByBlockAttribution,
    stripRatio: dropped.stripRatio,
    droppedMarkers: dropped.droppedMarkers.map((d) => ({ marker: d.marker, reason: d.reason })),
    rawAnswerSha256: rawAnswer.sha256,
    rawAnswerChars: rawAnswer.chars,
  };
}
