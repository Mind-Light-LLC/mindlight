import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './gallery.module.css';
import type { GuideCapabilityMedia } from './types';

/**
 * The media frame for one use case, in both the card and the dialog.
 *
 * Three states, and the third is the point: until a capability has been filmed
 * it renders a frame that NAMES the screen and says "clip in production" rather
 * than a grey box. A missing clip is a gap in our footage, not a gap in the
 * product, and the frame has to read that way or the gallery quietly turns
 * unfilmed features into unfinished ones.
 *
 * Motion is opt-in twice over: nothing autoplays under `prefers-reduced-motion`,
 * and in a card the clip only runs while the card is hovered or focused, so a
 * grid of use cases is never a grid of competing videos.
 */

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Both verbs are guarded on `paused` first. That is the right browser behavior
 * anyway (there is nothing to pause in a paused video), and it is what keeps
 * jsdom quiet: jsdom implements neither verb and reports the call through the
 * virtual console rather than throwing, so a try/catch cannot suppress it and
 * every run of this suite printed a wall of "Not implemented" stacks.
 *
 * The try/catch stays for the real browser, where autoplay can be refused.
 */
function safePlay(video: HTMLVideoElement | null) {
  if (!video || !video.paused) return;
  try {
    void video.play()?.catch(() => {});
  } catch {
    /* no media stack, or autoplay refused; the poster stands on its own */
  }
}

function safePause(video: HTMLVideoElement | null) {
  if (!video || video.paused) return;
  try {
    video.pause();
  } catch {
    /* no media stack */
  }
}

interface CapabilityMediaProps {
  media?: GuideCapabilityMedia;
  /** The screen this happens on; the pending frame's whole message. */
  window: string;
  /** Card: play only while hovered/focused. Dialog: play on open. */
  variant: 'card' | 'dialog';
  /** Card-only: the parent's hover/focus state. */
  active?: boolean;
  /** Dialog-only: rendered over the footage. */
  caption?: string;
}

export default function CapabilityMedia({
  media,
  window: windowName,
  variant,
  active = false,
  caption,
}: CapabilityMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const isDialog = variant === 'dialog';
  const [playing, setPlaying] = useState(false);

  const clip = media?.clip;
  const filmed = Boolean(clip || media?.poster);
  const shouldRun = clip ? (isDialog ? playing : active && !reducedMotion) : false;

  useEffect(() => {
    if (!clip) return;
    setPlaying(isDialog && !reducedMotion);
  }, [clip, isDialog, reducedMotion]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !clip) return;
    if (shouldRun) {
      safePlay(video);
      return;
    }
    safePause(video);
    // A card that stops mid-thought and resumes there next hover reads broken.
    if (!isDialog) video.currentTime = 0;
  }, [shouldRun, clip, isDialog]);

  const toggle = useCallback(() => setPlaying((was) => !was), []);

  const frameClass = [
    styles.media,
    isDialog ? styles.mediaLarge : '',
    filmed ? '' : styles.mediaEmpty,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={frameClass}>
      {!isDialog && <span className={styles.mediaRule} aria-hidden="true" />}

      {media?.poster && (
        <img className={styles.mediaFill} src={media.poster} alt={media.alt} loading="lazy" />
      )}

      {clip && (
        <video
          ref={videoRef}
          className={`${styles.mediaFill} ${styles.mediaClip} ${
            shouldRun ? styles.mediaClipVisible : ''
          }`}
          src={clip}
          poster={media?.poster}
          aria-label={media?.alt}
          muted
          loop
          playsInline
          preload={isDialog ? 'metadata' : 'none'}
        />
      )}

      {!filmed && (
        <div className={styles.pending}>
          <span className={styles.pendingWindow}>{windowName}</span>
          <span className={styles.pendingNote}>Clip in production</span>
        </div>
      )}

      {isDialog && caption && <div className={styles.mediaCaption}>{caption}</div>}

      {isDialog && clip && (
        <button type="button" className={styles.playToggle} onClick={toggle}>
          {playing ? 'Pause' : 'Play'}
        </button>
      )}
    </div>
  );
}
