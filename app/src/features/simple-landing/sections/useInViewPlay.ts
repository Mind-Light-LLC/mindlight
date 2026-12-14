/**
 * Shared play/pause control for the below-fold animated sections: loops hold
 * paused until the section scrolls into view, and pause again off-screen so a
 * dozen CSS timelines never burn CPU nobody is watching. Environments without
 * IntersectionObserver (prerender) just play.
 */
import { useEffect, useRef, useState } from 'react';

export interface InViewPlay {
  ref: React.MutableRefObject<HTMLElement | null>;
  /** '1' while the section intersects the viewport, else '0' (data-play value). */
  play: '0' | '1';
}

export function useInViewPlay(threshold = 0.15): InViewPlay {
  const ref = useRef<HTMLElement | null>(null);
  const [play, setPlay] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setPlay(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => setPlay(entries.some((e) => e.isIntersecting)),
      { threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, play: play ? '1' : '0' };
}
