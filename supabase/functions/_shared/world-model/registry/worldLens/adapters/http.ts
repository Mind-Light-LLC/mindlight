/**
 * The one HTTP seam the World Lens adapters share.
 *
 * Every adapter takes a `fetchJson` so tests drive it with canned bodies and
 * no network, and so a publisher that is down becomes a typed failure rather
 * than a thrown string. A publisher's outage is reported as `no_data` with the
 * reason by the adapter, never as a number.
 *
 * No `any`. No em dashes.
 */

export type FetchJson = (url: string) => Promise<JsonResult>;

export type JsonResult =
  | { ok: true; status: number; body: unknown }
  | { ok: false; status: number | null; reason: string };

const DEFAULT_TIMEOUT_MS = 12_000;

/** `fetch` with a timeout and a JSON body, failing closed on anything odd. */
export function fetchJsonWith(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): FetchJson {
  return async (url) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return { ok: false, status: res.status, reason: `HTTP ${res.status}` };
      const body: unknown = await res.json();
      return { ok: true, status: res.status, body };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'request failed';
      return { ok: false, status: null, reason };
    } finally {
      clearTimeout(timer);
    }
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function yearOrNull(value: unknown): number | null {
  const n = numberOrNull(typeof value === 'string' ? value.slice(0, 4) : value);
  return n !== null && Number.isInteger(n) && n > 1900 && n < 2200 ? n : null;
}
