/**
 * Deterministic dedup keys for CSV donor imports.
 *
 * Why this exists: the importer used to mint
 * `manual-csv-${Date.now()}-${Math.random()}` per row per import, so no two
 * imports of the same file ever produced the same `external_id`. The
 * orchestrator upserts donations on an `external_id` conflict target, so that
 * key made the dedup unreachable by construction and every re-import of a file
 * duplicated every gift in it. Re-importing after fixing a column mapping is
 * the normal first move in a CRM migration, not an edge case.
 *
 * The key must survive a re-export of the same data, so it is derived from the
 * row's mapped CONTENT rather than from time, randomness, or file position.
 *
 * Two rows can legitimately be identical on every mapped field: a donor giving
 * 50 dollars twice on the same day to the same campaign is one donor and two
 * gifts. Collapsing those would be a worse bug than duplicating them, so the
 * key carries an occurrence number counted among rows sharing a canonical
 * form. That is stable under re-export and independent of row ORDER, which a
 * plain file ordinal would not be.
 *
 * When the export carries its own gift identifier (every donor CRM emits one:
 * LGL gift id, Bloomerang transaction id, NPSP opportunity id), prefer it. It
 * is the only key that stays stable when the org edits a gift in the old
 * system and re-exports.
 */

const FNV_OFFSET_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const U64_MASK = 0xffffffffffffffffn;

/** FNV-1a over UTF-8, 64-bit. Not cryptographic; it only has to avoid collisions. */
function fnv1a64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = FNV_OFFSET_64;
  for (const byte of bytes) {
    hash = ((hash ^ BigInt(byte)) * FNV_PRIME_64) & U64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Length-prefixes each part before joining, so no field value can impersonate
 * a delimiter and make two different gifts share a canonical form.
 */
function joinUnambiguously(parts: readonly string[]): string {
  return parts.map((part) => `${part.length}:${part}`).join('|');
}

export interface KeyableRow {
  donor_name?: string | null;
  donor_email?: string | null;
  amount?: number | null;
  created_at?: string | null;
  campaign?: string | null;
  /** A gift identifier lifted from the export, when the org mapped one. */
  source_gift_id?: string | null;
}

/** The fields that identify a gift, normalized so trivial edits do not fork the key. */
export function canonicalGiftForm(row: KeyableRow): string {
  return joinUnambiguously([
    (row.donor_email || '').trim().toLowerCase(),
    (row.donor_name || '').trim().toLowerCase(),
    typeof row.amount === 'number' ? row.amount.toFixed(2) : '',
    (row.created_at || '').slice(0, 10),
    (row.campaign || '').trim().toLowerCase(),
  ]);
}

/**
 * Assigns every row a dedup key. Pure, and a function of the row multiset
 * alone: the same rows in any order produce the same set of keys.
 */
export function assignImportKeys(rows: readonly KeyableRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const mapped = (row.source_gift_id || '').trim();
    if (mapped) return `gift:${mapped}`;

    const canonical = canonicalGiftForm(row);
    const occurrence = (seen.get(canonical) ?? 0) + 1;
    seen.set(canonical, occurrence);
    return `csv:${fnv1a64(canonical)}:${occurrence}`;
  });
}
