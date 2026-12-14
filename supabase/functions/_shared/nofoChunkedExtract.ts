/**
 * Chunked NOFO extraction.
 *
 * The single-shot path fed only the first 30,000 characters of an uploaded NOFO
 * to the model, so anything past roughly the first 12 pages (deadlines,
 * attachment lists, buried requirements) was silently dropped while the UI still
 * reported a clean parse. This module slices the full text into overlapping
 * windows, runs the same extraction prompt over each, merges the JSON payloads,
 * and reports honest coverage so callers can say what was actually read.
 *
 * Merge rules by field shape:
 *   - scalar strings (summary): first non-empty window wins (window 1 is the
 *     document overview, so it is the right summary).
 *   - arrays: concatenated and de-duplicated on a normalized identity key.
 *   - nested objects (timeline, financials, application_tasks): merged key by
 *     key, first non-empty value wins; array-valued keys de-duplicate.
 *   - cost_sharing: true when any window says true (a cost-share rule stated
 *     once anywhere in the NOFO applies to the whole application).
 */

export const NOFO_CHUNK_CHARS = 30_000;
const CHUNK_OVERLAP_CHARS = 1_500;
/** Ceiling on model calls per upload. 8 x 30k covers a 240k-char NOFO. */
export const NOFO_MAX_CHUNKS = 8;
/** The prompt asks for 8-15 follow-up questions; keep that budget after merge. */
const MAX_MERGED_QUESTIONS = 15;

export interface NofoExtractCoverage {
  /** Characters of NOFO text the caller handed us. */
  totalChars: number;
  /** Characters actually sent to the model across all successful windows. */
  charsRead: number;
  /** Windows attempted. */
  chunkCount: number;
  /** Windows that errored or returned unparseable JSON. */
  chunksFailed: number;
  /** True when every character was read by at least one successful window. */
  complete: boolean;
}

export interface ChunkedNofoExtractResult {
  extracted: Record<string, unknown>;
  coverage: NofoExtractCoverage;
}

/** Runs one JSON-mode model call. Injected so this module stays testable. */
export type NofoJsonCaller = (prompt: string) => Promise<Record<string, unknown>>;

/** Fields merged as objects rather than replaced wholesale. */
const OBJECT_FIELDS = ['application_tasks', 'financials', 'timeline', 'post_award'] as const;

/** Fields merged as de-duplicated arrays. */
const ARRAY_FIELDS = [
  'categories',
  'key_requirements',
  'required_documents',
  'eligibility_checklist',
  'hidden_requirements',
  'evaluation_criteria',
  'nofo_parsed_questions',
] as const;

/**
 * Slices text into overlapping windows. The overlap keeps a requirement that
 * straddles a boundary readable in at least one window; the de-duplicating merge
 * then collapses the double sighting.
 */
export function chunkNofoText(
  text: string,
  chunkSize: number = NOFO_CHUNK_CHARS,
  overlap: number = CHUNK_OVERLAP_CHARS,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= chunkSize) return [trimmed];

  const stride = Math.max(1, chunkSize - overlap);
  const chunks: string[] = [];
  for (let start = 0; start < trimmed.length && chunks.length < NOFO_MAX_CHUNKS; start += stride) {
    chunks.push(trimmed.slice(start, start + chunkSize));
  }
  return chunks;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isEmptyValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (isPlainObject(value)) return Object.keys(value).length === 0;
  return false;
}

/**
 * Identity for de-duplication. Objects are keyed on whichever descriptive field
 * the prompt uses for that array; falls back to the whole JSON so distinct items
 * are never collapsed just because they lack a known field.
 */
function identityKey(item: unknown): string {
  if (typeof item === 'string') return item.trim().toLowerCase();
  if (!isPlainObject(item)) return JSON.stringify(item ?? null);

  const candidates = [
    item.requirement,
    item.document_name,
    item.question,
    item.criterion,
    item.task,
    // Post-award reporting entries key on the report name, so the same report
    // seen in two overlapping windows collapses instead of listing twice.
    item.report,
    item.text,
    item.name,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim().toLowerCase().replace(/\s+/g, ' ');
    }
  }
  return JSON.stringify(item);
}

function mergeArrays(values: unknown[][]): unknown[] {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const list of values) {
    for (const item of list) {
      if (isEmptyValue(item)) continue;
      const key = identityKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

/** Merges nested objects key by key: arrays de-duplicate, scalars take the first non-empty. */
function mergeObjects(objects: Record<string, unknown>[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const arrayKeys = new Set<string>();

  for (const obj of objects) {
    for (const [key, value] of Object.entries(obj)) {
      if (isEmptyValue(value)) continue;
      if (Array.isArray(value)) {
        arrayKeys.add(key);
        const prior = Array.isArray(out[key]) ? (out[key] as unknown[]) : [];
        out[key] = mergeArrays([prior, value]);
        continue;
      }
      if (isPlainObject(value)) {
        const prior = isPlainObject(out[key]) ? (out[key] as Record<string, unknown>) : {};
        out[key] = mergeObjects([prior, value]);
        continue;
      }
      if (!arrayKeys.has(key) && isEmptyValue(out[key])) out[key] = value;
    }
  }
  return out;
}

/**
 * Folds per-window extracts into one payload shaped exactly like a single-shot
 * extract, so every downstream mapper and UI reads it unchanged.
 */
export function mergeNofoExtracts(extracts: Record<string, unknown>[]): Record<string, unknown> {
  const usable = extracts.filter((extract) => isPlainObject(extract) && !('_raw' in extract));
  if (usable.length === 0) return {};

  const merged: Record<string, unknown> = {};

  // Summary and any other loose scalars: first window that produced one.
  for (const extract of usable) {
    for (const [key, value] of Object.entries(extract)) {
      const isStructured =
        (OBJECT_FIELDS as readonly string[]).includes(key) ||
        (ARRAY_FIELDS as readonly string[]).includes(key) ||
        key === 'cost_sharing';
      if (isStructured || isEmptyValue(value)) continue;
      if (isEmptyValue(merged[key])) merged[key] = value;
    }
  }

  for (const field of ARRAY_FIELDS) {
    const lists = usable
      .map((extract) => extract[field])
      .filter((value): value is unknown[] => Array.isArray(value));
    if (lists.length === 0) continue;
    const items = mergeArrays(lists);
    if (items.length > 0) {
      merged[field] =
        field === 'nofo_parsed_questions' ? items.slice(0, MAX_MERGED_QUESTIONS) : items;
    }
  }

  for (const field of OBJECT_FIELDS) {
    const objects = usable.map((extract) => extract[field]).filter(isPlainObject);
    if (objects.length === 0) continue;
    const value = mergeObjects(objects);
    if (Object.keys(value).length > 0) merged[field] = value;
  }

  // A cost-share obligation stated in any window binds the whole application.
  if (usable.some((extract) => extract.cost_sharing === true)) {
    merged.cost_sharing = true;
  } else if (usable.some((extract) => extract.cost_sharing === false)) {
    merged.cost_sharing = false;
  }

  return merged;
}

/**
 * Runs the extraction prompt across every window of the NOFO and merges the
 * results. Windows run concurrently to stay inside the Edge wall clock. A window
 * that throws or returns unparseable JSON is counted as failed and skipped: a
 * partial extract with honest coverage beats failing the whole upload.
 */
export async function extractNofoFromText(options: {
  text: string;
  prompt: string;
  callJson: NofoJsonCaller;
  chunkSize?: number;
}): Promise<ChunkedNofoExtractResult> {
  const { text, prompt, callJson, chunkSize = NOFO_CHUNK_CHARS } = options;
  const chunks = chunkNofoText(text, chunkSize);
  const totalChars = text.trim().length;

  if (chunks.length === 0) {
    return {
      extracted: {},
      coverage: { totalChars, charsRead: 0, chunkCount: 0, chunksFailed: 0, complete: false },
    };
  }

  const settled = await Promise.all(
    chunks.map(async (chunk, index) => {
      const header = `\n--- UPLOADED NOFO TEXT, SECTION ${index + 1} OF ${chunks.length} (${chunk.length} chars) ---\n`;
      try {
        const result = await callJson(prompt + header + chunk + '\n');
        if (!isPlainObject(result) || '_raw' in result || Object.keys(result).length === 0) {
          return { ok: false as const, chars: chunk.length, value: {} };
        }
        return { ok: true as const, chars: chunk.length, value: result };
      } catch (err) {
        console.warn(`[nofoChunkedExtract] section ${index + 1} failed:`, err);
        return { ok: false as const, chars: chunk.length, value: {} };
      }
    }),
  );

  const succeeded = settled.filter((entry) => entry.ok);
  const chunksFailed = settled.length - succeeded.length;
  // Overlap makes the naive sum overcount; cap at the document length so the
  // reported number can never claim more coverage than the document has.
  const charsRead = Math.min(
    totalChars,
    succeeded.reduce((sum, entry) => sum + entry.chars, 0),
  );

  return {
    extracted: mergeNofoExtracts(succeeded.map((entry) => entry.value)),
    coverage: {
      totalChars,
      charsRead,
      chunkCount: chunks.length,
      chunksFailed,
      complete: chunksFailed === 0 && charsRead >= totalChars,
    },
  };
}
