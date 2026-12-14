import type { PhilTurnBeatItem } from '../../components/phil-chat-messages/PhilTurnBeats';

const NEAR_DUPLICATE_JACCARD_THRESHOLD = 0.55;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function tokenizeWords(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  if (!normalized) return new Set();
  return new Set(normalized.split(/\s+/).filter((token) => token.length > 0));
}

export function jaccardSimilarity(a: string, b: string): number {
  const tokensA = tokenizeWords(a);
  const tokensB = tokenizeWords(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isLiveBeatSupersededByFinalized(
  liveText: string,
  finalized: readonly PhilTurnBeatItem[],
  combinedFinalizedText: string,
): boolean {
  const trimmed = liveText.trim();
  if (!trimmed) return true;
  if (jaccardSimilarity(trimmed, combinedFinalizedText) >= NEAR_DUPLICATE_JACCARD_THRESHOLD) {
    return true;
  }
  if (
    finalized.some(
      (beat) => jaccardSimilarity(trimmed, beat.text) >= NEAR_DUPLICATE_JACCARD_THRESHOLD,
    )
  ) {
    return true;
  }
  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length >= 2) {
    const overlappingParagraphs = paragraphs.filter((para) =>
      finalized.some(
        (beat) => jaccardSimilarity(para, beat.text) >= NEAR_DUPLICATE_JACCARD_THRESHOLD,
      ),
    );
    if (overlappingParagraphs.length >= 2) return true;
  }
  return false;
}

function toBeat(raw: unknown, fallbackIndex: number): PhilTurnBeatItem | null {
  const rec = asRecord(raw);
  if (!rec || typeof rec.text !== 'string' || rec.text.trim().length === 0) return null;
  const workItemId: string | null | undefined =
    typeof rec.workItemId === 'string'
      ? rec.workItemId
      : rec.workItemId === null
        ? null
        : undefined;
  return {
    index: typeof rec.index === 'number' ? rec.index : fallbackIndex,
    ...(typeof rec.kind === 'string' ? { kind: rec.kind } : {}),
    text: rec.text,
    ...(Array.isArray(rec.blocks) ? { blocks: rec.blocks as readonly unknown[] } : {}),
    ...(Array.isArray(rec.citations) ? { citations: rec.citations as readonly unknown[] } : {}),
    ...(typeof rec.expects === 'string' ? { expects: rec.expects } : {}),
    ...(workItemId !== undefined ? { workItemId } : {}),
  };
}

/**
 * Map `envelope.sendToUser.beats` onto `PhilChatMessage.beats`. Looks at every
 * place the turn envelope can surface the metadata. Returns undefined for no
 * beats so a single-beat turn stays byte-unchanged (the renderer needs 2+).
 */
export function resolveSendToUserBeats(
  ...sources: ReadonlyArray<unknown>
): PhilTurnBeatItem[] | undefined {
  for (const source of sources) {
    const root = asRecord(source);
    if (!root) continue;
    const sendToUser =
      asRecord(root.sendToUser) ??
      asRecord(asRecord(root.message)?.sendToUser) ??
      asRecord(asRecord(root.run)?.sendToUser);
    const rawBeats = sendToUser?.beats;
    if (!Array.isArray(rawBeats)) continue;
    const beats = rawBeats
      .map((beat, i) => toBeat(beat, i))
      .filter((beat): beat is PhilTurnBeatItem => beat !== null);
    if (beats.length > 1) return beats;
  }
  return undefined;
}

/**
 * Merge streamed beats with finalized envelope beats and `responseContent`.
 * Distinct earlier preamble beats stay first in chronological order, while
 * unsplit or pre-verification draft beats are superseded by finalized beats or
 * post-verify `responseContent` so the user never sees duplicate replies.
 */
export function mergeAppendOnlyBeats({
  streamedBeats,
  finalizedBeats,
  responseContent,
}: {
  streamedBeats?: readonly PhilTurnBeatItem[] | null;
  finalizedBeats?: readonly PhilTurnBeatItem[] | null;
  responseContent: string;
}): PhilTurnBeatItem[] | undefined {
  const merged: PhilTurnBeatItem[] = [];
  const seenTexts = new Set<string>();

  const pushUnique = (beat: PhilTurnBeatItem) => {
    const trimmed = typeof beat.text === 'string' ? beat.text.trim() : '';
    if (!trimmed || seenTexts.has(trimmed)) return;
    const prev = merged[merged.length - 1];
    if (prev && jaccardSimilarity(prev.text, trimmed) >= NEAR_DUPLICATE_JACCARD_THRESHOLD) {
      seenTexts.delete(prev.text.trim());
      seenTexts.add(trimmed);
      merged[merged.length - 1] = { ...prev, ...beat, text: beat.text, index: merged.length - 1 };
      return;
    }
    seenTexts.add(trimmed);
    merged.push({ ...beat, index: merged.length });
  };

  const live = Array.isArray(streamedBeats) ? streamedBeats : [];
  const finalized = Array.isArray(finalizedBeats) ? finalizedBeats : [];

  if (finalized.length > 0) {
    const combinedFinalizedText = finalized
      .map((beat) => (typeof beat.text === 'string' ? beat.text.trim() : ''))
      .filter(Boolean)
      .join('\n\n');
    for (const beat of live) {
      const liveText = typeof beat.text === 'string' ? beat.text : '';
      if (!isLiveBeatSupersededByFinalized(liveText, finalized, combinedFinalizedText)) {
        pushUnique(beat);
      }
    }
    for (const beat of finalized) pushUnique(beat);
  } else {
    for (const beat of live) pushUnique(beat);
    const trimmedContent = typeof responseContent === 'string' ? responseContent.trim() : '';
    if (live.length > 0 && trimmedContent.length > 0) {
      const nearDupIdx = merged.findIndex(
        (beat) => jaccardSimilarity(beat.text, trimmedContent) >= NEAR_DUPLICATE_JACCARD_THRESHOLD,
      );
      if (nearDupIdx >= 0) {
        const existing = merged[nearDupIdx]!;
        seenTexts.delete(existing.text.trim());
        seenTexts.add(trimmedContent);
        merged[nearDupIdx] = { ...existing, text: trimmedContent };
      } else {
        const alreadyCovered = merged.some(
          (beat) =>
            beat.text.trim() === trimmedContent || trimmedContent.startsWith(beat.text.trim()),
        );
        if (!alreadyCovered) {
          pushUnique({ index: merged.length, kind: 'finding', text: trimmedContent });
        }
      }
    }
  }

  return merged.length > 1 ? merged : undefined;
}
