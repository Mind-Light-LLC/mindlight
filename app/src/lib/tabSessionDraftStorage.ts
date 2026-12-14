/**
 * Versioned JSON blobs in sessionStorage for tab-discard / reload recovery.
 */

export const TAB_SESSION_DRAFT_FORMAT_VERSION = 1;

/** Stay under typical ~5MB sessionStorage limits per origin. */
export const TAB_SESSION_DRAFT_MAX_BYTES = 4_500_000;

export type TabSessionDraftEnvelope = {
  formatVersion: number;
  kind: string;
  savedAt: string;
  payload: unknown;
};

export function writeTabSessionDraft(key: string, kind: string, payload: unknown): boolean {
  try {
    const envelope: TabSessionDraftEnvelope = {
      formatVersion: TAB_SESSION_DRAFT_FORMAT_VERSION,
      kind,
      savedAt: new Date().toISOString(),
      payload,
    };
    const raw = JSON.stringify(envelope);
    if (raw.length > TAB_SESSION_DRAFT_MAX_BYTES) {
      console.warn('[tabSessionDraft] snapshot too large, skipping write', { key, kind });
      return false;
    }
    sessionStorage.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function readTabSessionDraft<T>(key: string, kind: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TabSessionDraftEnvelope;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.formatVersion !== TAB_SESSION_DRAFT_FORMAT_VERSION) return null;
    if (parsed.kind !== kind) return null;
    return parsed.payload as T;
  } catch {
    return null;
  }
}

export function clearTabSessionDraft(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Envelope `savedAt` for TTL checks (payload does not duplicate it). */
export function readTabSessionDraftSavedAt(key: string): string | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TabSessionDraftEnvelope;
    return typeof parsed.savedAt === 'string' ? parsed.savedAt : null;
  } catch {
    return null;
  }
}
