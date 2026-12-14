import { useEffect, useState } from 'react';
import { greetingTimeKeyForHour, type GreetingTimeKey } from './greeting';

/** Same cadence as the scene clock, so the words and the palette turn together. */
const GREETING_TICK_MS = 60_000;

/**
 * The viewer's local time-of-day, as a copy key, kept fresh across boundaries.
 *
 * It ticks rather than resolving once at mount for the case this whole change is
 * about: a workspace left open through 5pm should stop saying "Afternoon" on its
 * own. A dashboard is a tab people leave open all day, so mount time is often
 * hours stale.
 *
 * Local by construction. `Date#getHours` is the browser's own timezone, so this
 * needs no stored preference and no server-side guess about where anyone is.
 */
export function useGreetingTime(): GreetingTimeKey {
  const [key, setKey] = useState<GreetingTimeKey>(() =>
    greetingTimeKeyForHour(new Date().getHours()),
  );

  useEffect(() => {
    const tick = () => setKey(greetingTimeKeyForHour(new Date().getHours()));
    tick();
    const id = window.setInterval(tick, GREETING_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  return key;
}
