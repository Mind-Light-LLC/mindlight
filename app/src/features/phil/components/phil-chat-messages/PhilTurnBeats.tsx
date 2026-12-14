import React, { useEffect, useState } from 'react';
import bubbleStyles from './philReplyBubble.module.css';
import { renderText } from './renderText';

export type PhilTurnBeatKind = 'conversational' | 'finding' | 'artifact_handoff';

export interface PhilTurnBeatItem {
  readonly index?: number;
  readonly kind?: PhilTurnBeatKind | string;
  readonly text: string;
  readonly blocks?: readonly unknown[];
  readonly citations?: readonly unknown[];
  readonly expects?: string;
  readonly workItemId?: string | null;
}

export interface PhilTurnBeatsProps {
  readonly beats: readonly PhilTurnBeatItem[];
  readonly textStyle?: React.CSSProperties;
  readonly isStreaming?: boolean;
  readonly children?: React.ReactNode;
  /** Reveal bubbles sequentially one at a time (no letter-by-letter typewriter). */
  readonly animateArrival?: boolean;
  readonly staggerMs?: number;
  readonly onPendingChange?: (pending: boolean) => void;
}

const DEFAULT_STAGGER_MS = 520;

/**
 * Renders discrete multi-beat `send_to_user` bubbles for one Phil turn using
 * the reply bubble scene variables. Any trailing card or action slot passed via
 * `children` attaches to the final beat. When `animateArrival` is active,
 * newly-arriving bubbles pace in one at a time with an animated typing bubble
 * between each message; beats already shown during streaming never replay.
 */
export function PhilTurnBeats({
  beats,
  textStyle,
  isStreaming = false,
  children,
  animateArrival = false,
  staggerMs = DEFAULT_STAGGER_MS,
  onPendingChange,
}: PhilTurnBeatsProps) {
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    animateArrival && beats.length > 1 ? 1 : beats.length,
  );

  useEffect(() => {
    if (!animateArrival) {
      if (visibleCount !== beats.length) setVisibleCount(beats.length);
      return undefined;
    }
    if (beats.length <= 1) {
      if (visibleCount !== beats.length) setVisibleCount(beats.length);
      return undefined;
    }
    if (visibleCount > beats.length) {
      setVisibleCount(beats.length);
      return undefined;
    }
    if (visibleCount < 1) {
      setVisibleCount(1);
      return undefined;
    }
    if (visibleCount >= beats.length) return undefined;
    const timer = window.setTimeout(() => {
      setVisibleCount((prev) => Math.min(beats.length, Math.max(1, prev) + 1));
    }, staggerMs);
    return () => window.clearTimeout(timer);
  }, [animateArrival, beats.length, staggerMs, visibleCount]);

  const effectiveVisibleCount =
    beats.length === 0
      ? 0
      : animateArrival
        ? Math.min(beats.length, Math.max(1, visibleCount))
        : beats.length;
  const pendingMore = animateArrival && effectiveVisibleCount < beats.length;

  useEffect(() => {
    onPendingChange?.(pendingMore);
  }, [pendingMore, onPendingChange]);

  if (beats.length === 0) return null;

  const shownBeats = beats.slice(0, effectiveVisibleCount);

  return (
    <div className={bubbleStyles.reply}>
      <div className={bubbleStyles.group} data-testid="phil-turn-beats">
        {shownBeats.map((beat, idx) => {
          const isLast = idx === beats.length - 1;
          const beatIndex = beat.index ?? idx;
          const trimmedText = typeof beat.text === 'string' ? beat.text.trim() : '';

          return (
            <div key={`beat-${beatIndex}-${idx}`} className={bubbleStyles.row}>
              <div
                className={bubbleStyles.bubble}
                style={textStyle}
                data-beat-kind={beat.kind ?? 'finding'}
                data-beat-index={beatIndex}
                data-testid="phil-turn-beat"
              >
                {trimmedText.length > 0 ? renderText(trimmedText) : null}
                {isLast && children ? (
                  <div
                    data-testid="phil-turn-beat-slot"
                    style={{ marginTop: trimmedText.length > 0 ? '0.75rem' : 0 }}
                  >
                    {children}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
        {isStreaming ? (
          <div className={bubbleStyles.row} data-testid="phil-turn-beats-streaming-indicator">
            <div
              className={`${bubbleStyles.bubble} ${bubbleStyles.streamingDots}`}
              role="status"
              aria-label="Phil is writing the next message"
            >
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
            </div>
          </div>
        ) : pendingMore ? (
          <div className={bubbleStyles.row} data-testid="phil-turn-beat-pending">
            <div
              className={`${bubbleStyles.bubble} ${bubbleStyles.streamingDots}`}
              role="status"
              aria-label="Phil is typing"
            >
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
              <span className={bubbleStyles.streamingDot} aria-hidden="true" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
