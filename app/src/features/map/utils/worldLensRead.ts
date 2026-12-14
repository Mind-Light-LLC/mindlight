/**
 * World Lens reads: one lens's published readings for every country, through
 * the public `world-lens` Edge function (cell WL-04A).
 *
 * The browser asks the verb `world_rank` for the whole world at once (limit
 * 300); the Edge side reads the publisher through its read-through cache, so
 * the cache fills on the first toggle. Each reading keeps the publisher's
 * series code, source page and `rowRef`; a gap is a reason, never a zero.
 * Lives inside the feature so the visual gate can scope the cell to the map.
 */

export type WorldLensIndicatorRow = {
  placeId: string;
  value: number;
  year: number;
  source: string;
  seriesCode: string;
  sourceUrl: string;
  rowRef: string;
  confidence: string | null;
};

export type WorldLensSeries = {
  rows: WorldLensIndicatorRow[];
  /** When the Edge side answered; the legend prints it as the read time. */
  asOf: string | null;
  /** The verb's receipt line, "How I got this", when it sent one. */
  receiptLine: string | null;
  /** Why the series is empty, when the verb said so (publisher not wired, no source). */
  note: string | null;
};

export type WorldLensReadResult = { data: WorldLensSeries | null; error: Error | null };

/** The verb returns every country it holds under this cap. */
const WHOLE_WORLD = 300;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** One `Indicator` from the verb, or null for a gap or a malformed entry. */
export function parseIndicatorRow(raw: unknown): WorldLensIndicatorRow | null {
  if (!isRecord(raw) || 'reason' in raw) return null;
  const placeId = str(raw.placeId);
  const source = str(raw.source);
  const seriesCode = str(raw.seriesCode);
  const sourceUrl = str(raw.sourceUrl);
  const rowRef = str(raw.rowRef);
  const value = raw.value;
  const year = raw.year;
  if (
    !placeId ||
    !source ||
    !seriesCode ||
    !sourceUrl ||
    !rowRef ||
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    typeof year !== 'number' ||
    !Number.isInteger(year)
  ) {
    return null;
  }
  return {
    placeId,
    value,
    year,
    source,
    seriesCode,
    sourceUrl,
    rowRef,
    confidence: str(raw.confidence),
  };
}

/** The verb's `{ ok, data, provenance }` envelope to a series, or an error. */
export function parseWorldLensSeries(body: unknown): WorldLensReadResult {
  if (!isRecord(body))
    return { data: null, error: new Error('The World Lens answered with no body.') };
  if (body.ok !== true) {
    return { data: null, error: new Error(str(body.error) ?? 'The World Lens refused the read.') };
  }
  const data = isRecord(body.data) ? body.data : {};
  const provenance = isRecord(body.provenance) ? body.provenance : {};
  const receipt = isRecord(data.receipt) ? data.receipt : {};
  const rows = Array.isArray(data.readings)
    ? data.readings.map(parseIndicatorRow).filter((r): r is WorldLensIndicatorRow => r !== null)
    : [];
  return {
    data: {
      rows,
      asOf: str(provenance.asOf),
      receiptLine: str(receipt.line),
      note: str(data.unavailableReason),
    },
    error: null,
  };
}

export function worldLensEndpoint(): string | null {
  const base = import.meta.env.VITE_SUPABASE_URL;
  return typeof base === 'string' && base
    ? `${base.replace(/\/$/, '')}/functions/v1/world-lens`
    : null;
}

export type WorldLensVerb =
  'world_indicator' | 'world_rank' | 'world_places_where' | 'world_who_works_here' | 'map_focus';

export type WorldLensCall = {
  ok: boolean;
  data: Record<string, unknown>;
  provenance: Record<string, unknown>;
  error: string | null;
};

/** One verb through the public function, as `{ ok, data, provenance }`; a transport failure is an error. */
export async function callWorldLens(
  verb: WorldLensVerb,
  args: Record<string, string | number>,
): Promise<WorldLensCall> {
  const endpoint = worldLensEndpoint();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const refused = (error: string): WorldLensCall => ({
    ok: false,
    data: {},
    provenance: {},
    error,
  });
  if (!endpoint || typeof anonKey !== 'string' || !anonKey) {
    return refused('The World Lens endpoint is not configured.');
  }
  const params = new URLSearchParams({ verb });
  for (const [key, value] of Object.entries(args)) params.set(key, String(value));
  try {
    const response = await fetch(`${endpoint}?${params.toString()}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    const body: unknown = await response.json().catch(() => null);
    if (!isRecord(body)) return refused(`The World Lens answered ${response.status} with no body.`);
    if (!response.ok || body.ok !== true) {
      return refused(str(body.error) ?? `The World Lens answered ${response.status}.`);
    }
    return {
      ok: true,
      data: isRecord(body.data) ? body.data : {},
      provenance: isRecord(body.provenance) ? body.provenance : {},
      error: null,
    };
  } catch (error) {
    return refused(error instanceof Error ? error.message : String(error));
  }
}

/** Every reading the publisher has for one lens, newest year per place, via `world_rank`. */
export async function readWorldLensSeries(code: string): Promise<WorldLensReadResult> {
  const call = await callWorldLens('world_rank', { code, limit: WHOLE_WORLD });
  if (!call.ok)
    return { data: null, error: new Error(call.error ?? 'The World Lens refused the read.') };
  return parseWorldLensSeries({ ok: true, data: call.data, provenance: call.provenance });
}
