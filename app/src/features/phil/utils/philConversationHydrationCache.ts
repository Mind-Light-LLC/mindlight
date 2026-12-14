/**
 * Short-lived client cache so sidebar hover prefetch + subsequent open avoid a duplicate full fetch.
 * Not invalidated on remote edits — TTL is intentionally short (staleness tolerance).
 */

const TTL_MS = 120_000;
const MAX_IDS = 12;

export type CachedConversationPayload = unknown[];

type CacheEntry = { storedAtMs: number; messages: CachedConversationPayload };

const store = new Map<string, CacheEntry>();

const pruneStale = (): void => {
  const now = Date.now();
  const keysToDelete: string[] = [];
  for (const [id, row] of store) {
    if (now - row.storedAtMs > TTL_MS) keysToDelete.push(id);
  }
  for (const id of keysToDelete) store.delete(id);
};

const pruneOverflow = (): void => {
  if (store.size <= MAX_IDS) return;
  const sorted = [...store.entries()].sort((a, b) => a[1].storedAtMs - b[1].storedAtMs);
  while (sorted.length > MAX_IDS) {
    const drop = sorted.shift();
    if (drop) store.delete(drop[0]);
  }
};

export function getPhilConversationHydrationCache(id: string): CachedConversationPayload | null {
  if (!id.trim()) return null;
  pruneStale();
  const row = store.get(id);
  if (!row || Date.now() - row.storedAtMs > TTL_MS) return null;
  return row.messages;
}

export function setPhilConversationHydrationCache(
  id: string,
  messages: CachedConversationPayload,
): void {
  if (!id.trim() || !Array.isArray(messages) || messages.length < 1) return;
  store.set(id, { storedAtMs: Date.now(), messages });
  pruneStale();
  pruneOverflow();
}

/** Registered by Phil workspace runtime so sidebar rows can warm cache without prop drilling. */
let hoverPrefetchHandler: ((conversationId: string) => void) | null = null;

export function setPhilConversationHydrationPrefetchHandler(
  handler: ((conversationId: string) => void) | null,
): void {
  hoverPrefetchHandler = handler;
}

export function requestPhilConversationHydrationPrefetch(conversationId: string): void {
  const id = conversationId.trim();
  if (!id || getPhilConversationHydrationCache(id)) return;
  hoverPrefetchHandler?.(id);
}
