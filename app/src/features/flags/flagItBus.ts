import type { FlagEvidence } from './evidence';

/**
 * The one door into the sheet. A surface (the error card today; the rail and
 * Phil's dock in a later cell) dispatches a typed window event and
 * `FlagItHost`, mounted once in the scene chrome, opens the sheet. A window
 * event rather than a context so the error boundary, a class component
 * outside every provider, can open it too.
 */
export type FlagItSource = 'error_card' | 'rail' | 'phil' | 'manual';

export interface FlagItDetail {
  source: FlagItSource;
  evidence?: Partial<FlagEvidence>;
  suggestedLine?: string;
  suggestedSeverity?: 'idea';
}

export const FLAG_IT_EVENT = 'mindlight:flag-it:open';

/** How many hosts are listening. A door shows itself only while this is above zero. */
let hosts = 0;

export function openFlagIt(detail: FlagItDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<FlagItDetail>(FLAG_IT_EVENT, { detail }));
}

/**
 * Whether a sheet can open right now. The host is mounted in the workspace
 * chrome only, while the crash card also wraps the public pages (Home, the
 * map, Volunteer), so a door asks before it draws itself; a button that
 * dispatches to nobody is worse than no button. Flags from public pages are
 * FLAG_IT_PROGRAM.md section 8, call 4, still open.
 */
export function hasFlagItHost(): boolean {
  return hosts > 0;
}

/** Subscribe to open requests; returns the unsubscribe. */
export function subscribeFlagIt(listener: (detail: FlagItDetail) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<FlagItDetail>).detail;
    if (detail && typeof detail.source === 'string') listener(detail);
  };
  window.addEventListener(FLAG_IT_EVENT, handler);
  hosts += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    hosts -= 1;
    window.removeEventListener(FLAG_IT_EVENT, handler);
  };
}
