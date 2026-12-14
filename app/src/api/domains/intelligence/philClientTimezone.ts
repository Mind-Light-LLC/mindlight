/**
 * Resolve the client's IANA timezone (e.g. `America/Los_Angeles`) safely for
 * outgoing Phil chat requests. Returns `undefined` when `Intl` is unavailable,
 * throws, or returns an empty string.
 */
export function resolveClientTimezone(explicit?: string | null): string | undefined {
  if (typeof explicit === 'string' && explicit.trim().length > 0) {
    return explicit.trim();
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz.trim().length > 0 ? tz.trim() : undefined;
  } catch {
    return undefined;
  }
}
