import { useEffect, useState } from 'react';
import { mediaUp } from '@/styles/breakpoints';

const WIDE = mediaUp('lg');

function matchesWide(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(WIDE).matches
    : false;
}

/** True at the lg step and up, where the nav sits beside the content. */
export function useWideLayout(): boolean {
  const [wide, setWide] = useState(matchesWide);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(WIDE);
    const onChange = () => setWide(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return wide;
}

/**
 * Scrolls to the element a URL points at: the `#hash` when there is one, else
 * `fallbackId` (so `/developers/errors` opens on the errors section). The
 * router does not do this for a single-page app, and every problem `type` URL
 * the API returns is such a link.
 */
export function useScrollToTarget(hash: string, fallbackId: string | null): void {
  useEffect(() => {
    const id = hash.startsWith('#') ? decodeURIComponent(hash.slice(1)) : fallbackId;
    if (!id) return undefined;
    const scroll = () => {
      const el = document.getElementById(id);
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
    };
    scroll();
    // Again once fonts and the lazy route have settled: the app's ScrollToTop
    // and late layout shifts can otherwise leave the reader short of the target.
    const late = setTimeout(scroll, 400);
    return () => clearTimeout(late);
  }, [hash, fallbackId]);
}
