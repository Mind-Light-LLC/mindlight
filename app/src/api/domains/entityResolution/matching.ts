/**
 * Entity resolution - candidate generation (blocking), deterministic exact-key,
 * and probabilistic fuzzy name-key scoring.
 *
 * NON-PII only. Purpose-built strict scoring for entity resolution: a normalized
 * name key drives blocking and exact name equality, and the fuzzy stage blends
 * token Jaccard with Jaro-Winkler (order-tolerant + transposition-tolerant),
 * the conventional Splink-style name comparison. Kept self-contained and fully
 * typed; the JS Levenshtein helper in `src/utils/searchEngine.js` is untyped and
 * character-only, so it is intentionally not reused here.
 *
 * No `any`.
 */

import type {
  EntityCandidatePair,
  EntityExactKeys,
  EntityPairScore,
  EntityPairSignals,
  ResolvableEntity,
} from './types';

/** Weight of the deterministic signal when blending into the combined score. */
const DETERMINISTIC_WEIGHT = 1;

/** Blend weights for the fuzzy components (sum to 1). */
const TOKEN_JACCARD_WEIGHT = 0.5;
const JARO_WINKLER_WEIGHT = 0.5;

/** Legal-form and noise tokens dropped from name keys before comparison. */
const STOP_TOKENS = new Set<string>([
  'the',
  'inc',
  'incorporated',
  'llc',
  'llp',
  'ltd',
  'limited',
  'co',
  'corp',
  'corporation',
  'company',
  'foundation',
  'fund',
  'trust',
  'org',
  'organization',
  'organisation',
  'assn',
  'association',
  'society',
  'of',
  'and',
  'for',
  'a',
  'an',
]);

/**
 * Normalize a raw name to a comparison key: lowercased, ampersand expanded,
 * accents folded, punctuation stripped, stop tokens removed, single-spaced.
 */
export function normalizeName(raw: string): string {
  return tokenizeName(raw).join(' ');
}

/** Tokenize a raw name into normalized, stop-filtered tokens. */
export function tokenizeName(raw: string): string[] {
  const folded = raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (folded.length === 0) return [];
  return folded.split(/\s+/).filter((token) => token.length > 0 && !STOP_TOKENS.has(token));
}

/** Trim and lowercase an exact-key value; empty / nullish becomes null. */
function normalizeKeyValue(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

/** Block key for a record: first surviving name token, else a no-block sentinel. */
export function blockKeyFor(entity: ResolvableEntity): string {
  const tokens = tokenizeName(entity.name);
  if (tokens.length > 0) return `t:${tokens[0]}`;
  const ein = normalizeKeyValue(entity.exactKeys?.ein);
  if (ein) return `e:${ein}`;
  return 't:_';
}

/**
 * Candidate generation via blocking. Pairs only records that share a block key,
 * avoiding the full O(n^2) cartesian product. Same-id pairs are never produced.
 */
export function generateCandidatePairs(records: ResolvableEntity[]): EntityCandidatePair[] {
  const blocks = new Map<string, ResolvableEntity[]>();
  for (const record of records) {
    const key = blockKeyFor(record);
    const bucket = blocks.get(key);
    if (bucket) bucket.push(record);
    else blocks.set(key, [record]);
  }

  const pairs: EntityCandidatePair[] = [];
  for (const [blockKey, bucket] of blocks) {
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        const left = bucket[i];
        const right = bucket[j];
        if (left.id === right.id) continue;
        pairs.push({ left, right, blockKey });
      }
    }
  }
  return pairs;
}

/** Find the first deterministic exact-key match between two records, if any. */
function matchExactKey(
  a: EntityExactKeys | undefined,
  b: EntityExactKeys | undefined,
): keyof EntityExactKeys | null {
  if (!a || !b) return null;
  const fields: (keyof EntityExactKeys)[] = ['ein', 'externalId', 'canonicalUrl'];
  for (const field of fields) {
    const av = normalizeKeyValue(a[field]);
    const bv = normalizeKeyValue(b[field]);
    if (av !== null && av === bv) return field;
  }
  return null;
}

/** Token Jaccard over two token sets (0..1). Empty-vs-empty is 0. */
export function tokenJaccard(aTokens: string[], bTokens: string[]): number {
  const a = new Set(aTokens);
  const b = new Set(bTokens);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Jaro-Winkler similarity (0..1) over two normalized name strings. Tolerant of
 * transpositions and rewards a shared prefix. Empty-vs-empty is 0.
 */
export function jaroWinkler(a: string, b: string): number {
  const jaro = jaroSimilarity(a, b);
  if (jaro === 0) return 0;
  const prefixLength = sharedPrefixLength(a, b, 4);
  const scalingFactor = 0.1;
  return jaro + prefixLength * scalingFactor * (1 - jaro);
}

/** Raw Jaro similarity (0..1). */
function jaroSimilarity(a: string, b: string): number {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0 || b.length === 0) return 0;
  if (a === b) return 1;

  const matchDistance = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array<boolean>(a.length).fill(false);
  const bMatches = new Array<boolean>(b.length).fill(false);

  let matches = 0;
  for (let i = 0; i < a.length; i += 1) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, b.length);
    for (let j = start; j < end; j += 1) {
      if (bMatches[j]) continue;
      if (a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches += 1;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k += 1;
    if (a[i] !== b[k]) transpositions += 1;
    k += 1;
  }
  const t = transpositions / 2;
  const m = matches;
  return (m / a.length + m / b.length + (m - t) / m) / 3;
}

/** Length of the shared prefix between two strings, capped at `max`. */
function sharedPrefixLength(a: string, b: string, max: number): number {
  const limit = Math.min(max, a.length, b.length);
  let length = 0;
  for (let i = 0; i < limit; i += 1) {
    if (a[i] !== b[i]) break;
    length += 1;
  }
  return length;
}

/** Clamp a value into the 0..1 range. */
function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Score a single pair: deterministic exact-key short-circuit plus a blended
 * fuzzy name-key score. The combined score is 1 when a deterministic key
 * matches; otherwise it is the fuzzy blend.
 */
export function scoreEntityPair(a: ResolvableEntity, b: ResolvableEntity): EntityPairScore {
  const matchedKey = matchExactKey(a.exactKeys, b.exactKeys);
  const aKey = normalizeName(a.name);
  const bKey = normalizeName(b.name);
  const aTokens = tokenizeName(a.name);
  const bTokens = tokenizeName(b.name);

  const jaccard = clamp01(tokenJaccard(aTokens, bTokens));
  const jw = clamp01(jaroWinkler(aKey, bKey));
  const fuzzy = clamp01(jaccard * TOKEN_JACCARD_WEIGHT + jw * JARO_WINKLER_WEIGHT);
  const deterministic = matchedKey !== null ? DETERMINISTIC_WEIGHT : 0;
  const combined = matchedKey !== null ? 1 : fuzzy;

  const signals: EntityPairSignals = {
    exactKeyMatch: matchedKey !== null,
    matchedKey,
    nameKeyMatch: aKey.length > 0 && aKey === bKey,
    tokenJaccard: jaccard,
    jaroWinkler: jw,
  };

  return { deterministic, fuzzy, combined, signals };
}
