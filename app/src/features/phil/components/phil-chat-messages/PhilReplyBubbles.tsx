import React, { useEffect, useState } from 'react';
import { splitAssistantAnswerBeats } from './philAnswerAnatomy';
import styles from './philReplyBubble.module.css';
import { renderText } from './renderText';

const DEFAULT_REPLY_STAGGER_MS = 520;

export interface PhilReplyBubble {
  key: string;
  content: React.ReactNode;
  /** The answer beat this bubble carries (`findings`, `proposal`), when split. */
  beatKind?: string;
  'data-testid'?: string;
}

export interface PhilBlockSegment<B> {
  kind: 'prose' | 'cards';
  /** Index of the segment's first block in the turn, for a stable key. */
  start: number;
  blocks: B[];
}

function PhilPendingTypingBubble() {
  return (
    <div className={styles.row} data-testid="phil-reply-bubble-pending">
      <div
        className={`${styles.bubble} ${styles.streamingDots}`}
        role="status"
        aria-label="Phil is typing"
      >
        <span className={styles.streamingDot} aria-hidden="true" />
        <span className={styles.streamingDot} aria-hidden="true" />
        <span className={styles.streamingDot} aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * Typed blocks carry their own prose. The turn's blocks are cut, in order,
 * into runs: each run of prose blocks becomes one group of bubbles, and each
 * run of anything else (a figure, a table, a card) stays full-width cards
 * between them. Nothing is reordered, so "see the table below" still holds.
 */
export function segmentBlocks<B extends { kind: string }>(
  blocks: ReadonlyArray<B>,
): PhilBlockSegment<B>[] {
  const segments: PhilBlockSegment<B>[] = [];
  blocks.forEach((block, index) => {
    const kind = block.kind === 'prose' ? 'prose' : 'cards';
    const last = segments[segments.length - 1];
    if (last && last.kind === kind) last.blocks.push(block);
    else segments.push({ kind, start: index, blocks: [block] });
  });
  return segments;
}

/** True when segmented inline blocks split into 2+ sequential bubbles or steps. */
export function blockSegmentsHaveMultipleSteps<B extends { kind: string }>(
  blocks: ReadonlyArray<B>,
): boolean {
  let steps = 0;
  for (const segment of segmentBlocks(blocks)) {
    if (segment.kind === 'cards') {
      steps += 1;
    } else {
      for (const block of segment.blocks) {
        const markdown = (block as { markdown?: unknown }).markdown;
        const beats = typeof markdown === 'string' ? splitAssistantAnswerBeats(markdown) : [];
        steps += beats.length >= 2 ? beats.length : 1;
      }
    }
    if (steps > 1) return true;
  }
  return false;
}

/**
 * The bubbles for a plain-text answer: one per answer beat when the prose
 * splits into two or more, else the whole body (streamed, typed out, or
 * finished) in one bubble.
 */
export function answerBubbles({
  textBody,
  beats,
}: {
  textBody: React.ReactNode;
  beats: ReadonlyArray<{ id: string; kind: string; markdown: string }>;
}): PhilReplyBubble[] {
  if (textBody === null) return [];
  if (beats.length >= 2) {
    return beats.map((beat) => ({
      key: beat.id,
      beatKind: beat.kind,
      content: renderText(beat.markdown),
      'data-testid': 'phil-answer-beat',
    }));
  }
  return [{ key: 'lead', content: textBody }];
}

function proseBlockToBubbles<B extends { kind: string }>(
  block: B,
  blockIndex: number,
  renderBlocks: (blocks: B[], testId?: string) => React.ReactNode,
): PhilReplyBubble[] {
  const markdown = (block as { markdown?: unknown }).markdown;
  const beats = typeof markdown === 'string' ? splitAssistantAnswerBeats(markdown) : [];
  if (beats.length >= 2) {
    return beats.map((beat, beatIndex) => {
      const beatBlock: B = {
        ...block,
        markdown: beat.markdown,
        ...(beatIndex < beats.length - 1 && 'citations' in block ? { citations: undefined } : {}),
      };
      return {
        key: `prose-${blockIndex}-${beat.id}`,
        beatKind: beat.kind,
        content: renderBlocks([beatBlock], 'phil-block-bubble'),
      };
    });
  }
  return [
    {
      key: `prose-${blockIndex}`,
      content: renderBlocks([block], 'phil-block-bubble'),
    },
  ];
}

/**
 * A typed answer in turn order: each run of prose blocks as a group of bubbles
 * (one bubble per block, or one bubble per answer beat when a prose block
 * splits into multiple sections), each run of other blocks as full-width cards.
 */
export function PhilBlockSegments<B extends { kind: string }>({
  blocks,
  renderBlocks,
  textStyle,
  animateArrival = false,
  staggerMs = DEFAULT_REPLY_STAGGER_MS,
  onPendingChange,
}: {
  blocks: ReadonlyArray<B>;
  renderBlocks: (blocks: B[], testId?: string) => React.ReactNode;
  textStyle?: React.CSSProperties;
  animateArrival?: boolean;
  staggerMs?: number;
  onPendingChange?: (pending: boolean) => void;
}) {
  const segments = segmentBlocks(blocks);
  const lastProse = segments.map((segment) => segment.kind).lastIndexOf('prose');
  const prepared = segments.map((segment, segmentIndex) =>
    segment.kind === 'prose'
      ? {
          kind: 'prose' as const,
          start: segment.start,
          isLastProse: segmentIndex === lastProse,
          bubbles: segment.blocks.flatMap((block, index) =>
            proseBlockToBubbles(block, segment.start + index, renderBlocks),
          ),
        }
      : {
          kind: 'cards' as const,
          start: segment.start,
          blocks: segment.blocks,
        },
  );
  const totalSteps = prepared.reduce(
    (sum, item) => sum + (item.kind === 'prose' ? item.bubbles.length : 1),
    0,
  );
  const [visibleSteps, setVisibleSteps] = useState<number>(() =>
    animateArrival && totalSteps > 1 ? 1 : totalSteps,
  );

  useEffect(() => {
    if (!animateArrival || totalSteps <= 1) {
      if (visibleSteps !== totalSteps) setVisibleSteps(totalSteps);
      return undefined;
    }
    if (visibleSteps > totalSteps) {
      setVisibleSteps(totalSteps);
      return undefined;
    }
    if (visibleSteps >= totalSteps) return undefined;
    const timer = window.setTimeout(() => {
      setVisibleSteps((prev) => Math.min(totalSteps, Math.max(1, prev) + 1));
    }, staggerMs);
    return () => window.clearTimeout(timer);
  }, [animateArrival, totalSteps, staggerMs, visibleSteps]);

  const effectiveVisibleSteps =
    totalSteps === 0
      ? 0
      : animateArrival
        ? Math.min(totalSteps, Math.max(1, visibleSteps))
        : totalSteps;
  const pendingMore = animateArrival && effectiveVisibleSteps < totalSteps;

  useEffect(() => {
    onPendingChange?.(pendingMore);
  }, [pendingMore, onPendingChange]);

  let remaining = effectiveVisibleSteps;

  return (
    <>
      {prepared.map((segment) => {
        if (remaining <= 0) return null;
        if (segment.kind === 'prose') {
          const take = Math.min(segment.bubbles.length, remaining);
          remaining -= take;
          const showPending = pendingMore && remaining === 0;
          return (
            <PhilReplyBubbles
              key={`prose-${segment.start}`}
              textStyle={textStyle}
              showAvatar={segment.isLastProse}
              bubbles={segment.bubbles.slice(0, take)}
              showPendingIndicator={showPending}
            />
          );
        }
        remaining -= 1;
        const showPending = pendingMore && remaining === 0;
        return (
          <React.Fragment key={`cards-${segment.start}`}>
            {renderBlocks(segment.blocks)}
            {showPending ? (
              <div className={styles.group}>
                <PhilPendingTypingBubble />
              </div>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
}

/**
 * One reply's prose as a run of bubbles from Phil, grouped like a phone
 * thread: each bubble after the first pulls its top-left corner in, with no
 * avatar orb beside the thread.
 */
export function PhilReplyBubbles({
  bubbles,
  textStyle,
  showAvatar: _showAvatar = true,
  animateArrival = false,
  staggerMs = DEFAULT_REPLY_STAGGER_MS,
  showPendingIndicator = false,
  onPendingChange,
}: {
  bubbles: PhilReplyBubble[];
  /** The one prose type knob, so streamed and finished text read the same. */
  textStyle?: React.CSSProperties;
  /** Kept optional for caller compatibility; no orb avatar is rendered. */
  showAvatar?: boolean;
  /** Reveal multiple bubbles sequentially with a typing indicator between them. */
  animateArrival?: boolean;
  staggerMs?: number;
  /** Internal override used by `PhilBlockSegments` when pacing across segments. */
  showPendingIndicator?: boolean;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    animateArrival && bubbles.length > 1 ? 1 : bubbles.length,
  );

  useEffect(() => {
    if (!animateArrival || bubbles.length <= 1) {
      if (visibleCount !== bubbles.length) setVisibleCount(bubbles.length);
      return undefined;
    }
    if (visibleCount > bubbles.length) {
      setVisibleCount(bubbles.length);
      return undefined;
    }
    if (visibleCount >= bubbles.length) return undefined;
    const timer = window.setTimeout(() => {
      setVisibleCount((prev) => Math.min(bubbles.length, Math.max(1, prev) + 1));
    }, staggerMs);
    return () => window.clearTimeout(timer);
  }, [animateArrival, bubbles.length, staggerMs, visibleCount]);

  const effectiveVisibleCount =
    bubbles.length === 0
      ? 0
      : animateArrival
        ? Math.min(bubbles.length, Math.max(1, visibleCount))
        : bubbles.length;
  const pendingMore = animateArrival && effectiveVisibleCount < bubbles.length;

  useEffect(() => {
    onPendingChange?.(pendingMore);
  }, [pendingMore, onPendingChange]);

  if (bubbles.length === 0) return null;

  const shownBubbles = bubbles.slice(0, effectiveVisibleCount);

  return (
    <div className={styles.group} data-testid="phil-reply-bubbles">
      {shownBubbles.map((bubble) => (
        <div key={bubble.key} className={styles.row}>
          <div
            className={styles.bubble}
            style={textStyle}
            data-beat-kind={bubble.beatKind}
            data-testid={bubble['data-testid'] ?? 'phil-reply-bubble'}
          >
            {bubble.content}
          </div>
        </div>
      ))}
      {pendingMore || showPendingIndicator ? <PhilPendingTypingBubble /> : null}
    </div>
  );
}
