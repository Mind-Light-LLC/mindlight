import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import markdownStyles from './philMarkdown.module.css';

interface PhilStreamingTextProps {
  /** The growing assistant text (extends as `model_delta` chunks arrive). */
  text: string;
  /** True while the row is the live streaming provisional row. */
  isStreaming: boolean;
  /** Markdown -> nodes (the shared `renderStreamingText`). */
  renderer: (displayed: string) => React.ReactNode;
}

/**
 * Smoothly reveals streamed assistant text. The phil Edge delivers prose in a
 * few COARSE `model_delta` chunks (measured: ~4 chunks of 30-190 chars over ~3s),
 * so painting each chunk verbatim reads as "blocks appearing" rather than typing.
 * This re-paces the chunks into a steady, catch-up reveal with a live caret.
 *
 * The revealed count only advances while the same row streams (never resets on a
 * prefix-extension), and the step scales with the backlog so it keeps pace with a
 * fast stream without ever lagging far behind. Honors prefers-reduced-motion by
 * showing the full text with no caret.
 */
export function PhilStreamingText({ text, isStreaming, renderer }: PhilStreamingTextProps) {
  const reduceMotion = useReducedMotion();
  const revealedRef = useRef(reduceMotion ? text.length : 0);
  const [, force] = useState(0);

  // A shorter target than what we've revealed means this instance was reused for a
  // different (shorter) message; restart the reveal from the top.
  if (revealedRef.current > text.length) revealedRef.current = 0;

  useEffect(() => {
    if (reduceMotion) {
      revealedRef.current = text.length;
      force((n) => n + 1);
      return undefined;
    }
    // While streaming: a steady brisk-typing rate with GENTLE proportional catch-up
    // (no instant jumps) so coarse upstream chunks read as smooth typing. Once the
    // stream ends, drain fast so the row is fully revealed before the finalize hand-off
    // swaps in the complete text — eliminating the end-of-turn snap.
    const id = window.setInterval(() => {
      if (revealedRef.current >= text.length) {
        window.clearInterval(id);
        return;
      }
      const backlog = text.length - revealedRef.current;
      const step = isStreaming
        ? Math.max(6, Math.ceil(backlog / 5))
        : Math.max(28, Math.ceil(backlog / 3));
      revealedRef.current = Math.min(text.length, revealedRef.current + step);
      force((n) => n + 1);
    }, 24);
    return () => window.clearInterval(id);
  }, [text, isStreaming, reduceMotion]);

  const revealed = reduceMotion ? text.length : revealedRef.current;
  const showCaret = !reduceMotion && (isStreaming || revealed < text.length);

  return (
    // The caret is drawn by CSS after the last line of text (`philMarkdown.module.css`,
    // `.caretHost`), so it sits at the end of the sentence, not under the last block.
    // Citation markers are stripped inside the renderer on every path.
    <div className={markdownStyles.caretHost} data-caret={showCaret ? 'true' : 'false'}>
      {renderer(text.slice(0, revealed))}
    </div>
  );
}
