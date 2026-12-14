/**
 * Deterministic, order-insensitive hash of the answers snapshot at record time.
 *
 * The same content yields the same hash regardless of object key insertion order,
 * so a record made twice from identical answers stamps an identical package_hash.
 * The function never throws: null, a non-object, or a malformed / cyclic input
 * hashes to a stable, documented sentinel rather than raising. No crypto
 * dependency, no async; it runs in the browser. The algorithm is FNV-1a over a
 * canonical serialization, returned as a fixed-width 8-char hex string. No `any`.
 */

/** A JSON-ish leaf we can serialize deterministically. */
type Serializable = string | number | boolean | null;

/**
 * Coerce a non-container leaf to a stable token. A finite number and a boolean
 * serialize by value; a string is quoted; everything else (undefined, function,
 * symbol, bigint, NaN, Infinity) coerces to a single stable sentinel token so the
 * serialization is total and deterministic.
 */
function serializeLeaf(value: Serializable | undefined): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'number':
      return Number.isFinite(value) ? String(value) : '"~nonfinite~"';
    case 'boolean':
      return value ? 'true' : 'false';
    default:
      return '"~unserializable~"';
  }
}

/**
 * Recursively serialize a value into a canonical string: object keys sorted,
 * arrays in order, leaves stabilized. A `seen` set guards against cycles (a cyclic
 * reference serializes to a sentinel instead of recursing forever), keeping the
 * function total and never-throwing.
 */
function canonicalize(value: unknown, seen: Set<object>): string {
  if (value === null || typeof value !== 'object') {
    return serializeLeaf(value as Serializable | undefined);
  }
  if (seen.has(value)) return '"~cycle~"';
  seen.add(value);

  let out: string;
  if (Array.isArray(value)) {
    out = `[${value.map((entry) => canonicalize(entry, seen)).join(',')}]`;
  } else {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const parts = keys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key], seen)}`);
    out = `{${parts.join(',')}}`;
  }

  seen.delete(value);
  return out;
}

/** FNV-1a 32-bit hash of a string, returned as an 8-char zero-padded hex string. */
function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    // 32-bit FNV prime multiply via shifts, kept unsigned.
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Hash the stable-serialized answers snapshot. Empty or malformed input
 * (`null`, `{}`, a primitive, a cyclic shape) hashes to the sentinel for the
 * canonical empty-object string, so the record always stores a valid package_hash.
 */
export function computePackageHash(questionAnswers: unknown): string {
  const canonical =
    questionAnswers === null || typeof questionAnswers !== 'object'
      ? '{}'
      : canonicalize(questionAnswers, new Set<object>());
  return fnv1a(canonical);
}

/** Short display form: the first 12 hex chars (the full hash is 8 chars). */
export function shortPackageHash(hash: string): string {
  return hash.slice(0, 12);
}
