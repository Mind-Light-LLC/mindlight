const PHIL_HANDOFF_STORAGE_KEY = 'mindlight_phil_handoff';

export type PhilStoredHandoff = {
  conversationId?: string | null;
  modeKey?: string | null;
  openLatest?: boolean;
  prompt?: string | null;
  sourceContext?: Record<string, unknown> | null;
  /** When true, Phil sends the handoff prompt immediately after load (dashboard handoff only). */
  submitImmediately?: boolean;
};

export type PhilPendingHandoff = {
  prompt?: string | null;
  modeKey?: string | null;
  sourceContext: Record<string, unknown> | null;
  submitImmediately?: boolean;
};

export const clearPhilHandoff = () => {
  try {
    sessionStorage.removeItem(PHIL_HANDOFF_STORAGE_KEY);
  } catch {
    /* ignore */
  }
};

/**
 * Stage a handoff for the next Phil mount. `usePhilBootstrap` consumes it on
 * that mount; with `submitImmediately` the prompt auto-sends through the
 * governed send path. Fail-soft on storage errors (private mode): the sheet
 * still opens, the prompt is simply not auto-sent.
 */
export const storePhilHandoff = (handoff: PhilStoredHandoff) => {
  try {
    sessionStorage.setItem(PHIL_HANDOFF_STORAGE_KEY, JSON.stringify(handoff));
  } catch {
    /* ignore */
  }
};
