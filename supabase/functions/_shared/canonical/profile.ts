import type { CanonicalObjectName } from './objects.ts';

/**
 * A connector profile: how one tool's export becomes canonical records.
 *
 * This is the file a new connector costs. It is DATA, not code, which is the
 * whole economic argument for the canonical model: supporting Handbid is
 * writing down which of its columns mean what, not building an integration.
 *
 * ── Why matching is declared rather than inferred ────────────────────────────
 *
 * `connectorGovernance.previewFieldMappings` already infers mappings from
 * column names by regex, and it stays: it is what lets an unknown spreadsheet
 * be useful on first contact. But inference alone cannot be the product,
 * because the failures are silent and sector-specific. "Value" means fair
 * market value on an auction export and gift amount on a CRM export. "Units"
 * means pounds at a food bank and sessions at a case management system. A
 * regex that guesses right for one org guesses wrong for the next, and nothing
 * about the resulting number looks wrong afterwards.
 *
 * So a profile is the authored answer for a tool we have actually seen an
 * export from, and inference is the fallback for one we have not. The resolver
 * reports which of the two produced every field, so a person reviewing an
 * import can tell a known mapping from a guess.
 */

/** Transforms a source cell can go through. Closed set, deliberately small. */
export type Transform =
  | { kind: 'trim' }
  /** Strip currency symbols, thousands separators, parens-negatives. */
  | { kind: 'money' }
  | { kind: 'number' }
  /** Parse to ISO. `dayFirst` for exports from non-US locales. */
  | { kind: 'date'; dayFirst?: boolean }
  | { kind: 'boolean' }
  /** Map source values onto a canonical enum. Unlisted values fall through. */
  | { kind: 'enum'; values: Record<string, string> }
  /** Take one half of a "Last, First" or "First Last" column. */
  | { kind: 'name_part'; part: 'first' | 'last' }
  /** Ignore the cell and write a fixed value. */
  | { kind: 'constant'; value: string | number | boolean };

export interface FieldMapping {
  /** Canonical field this fills. */
  to: string;
  /**
   * Source headers that fill it, best first. Compared case-insensitively with
   * punctuation and whitespace collapsed, so "Fair Market Value", "fair_market_value"
   * and "FMV " all match the same entry.
   */
  from: readonly string[];
  transforms?: readonly Transform[];
  /**
   * Fill this from a fixed value when no source column matches. Used for facts
   * the export states by existing rather than by having a column: every row of
   * a Handbid item report is an auction lot, so `kind` is 'auction_purchase'
   * whether or not the file says so.
   */
  default?: string | number | boolean;
}

export interface ObjectMapping {
  object: CanonicalObjectName;
  /**
   * Source column holding the record's id in the source system. Without one the
   * importer synthesises a stable id by hashing the mapped values, which works
   * but makes a re-import of a corrected file create new records instead of
   * updating. Name it whenever the export has one.
   */
  externalIdFrom?: readonly string[];
  fields: readonly FieldMapping[];
}

export interface ConnectorProfile {
  /** Connector key, matching `src/config/integrations` so the two never drift. */
  connector: string;
  /** Human name of the specific export, e.g. "Bidder Transaction Report". */
  exportName: string;
  /**
   * Headers that identify this export. If a file carries all of them, this
   * profile applies. Kept short and distinctive: matching on one common header
   * like "Email" would claim every file in the sector.
   */
  signature: readonly string[];
  /** One export can produce several objects. A gala file yields all three. */
  objects: readonly ObjectMapping[];
  /**
   * What this profile knowingly does not carry, in plain words, shown to the
   * person importing. This is the honesty contract from `objects.ts` made
   * concrete per connector: partial fidelity is fine, silent loss is not.
   */
  knownGaps?: readonly string[];
}

/** Collapse a header for comparison: lowercase, alphanumerics only. */
export function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Find which of a mapping's candidate headers is present, preferring the
 * earliest listed. Returns the ORIGINAL header so the caller can read the row.
 */
export function matchHeader(
  candidates: readonly string[],
  headers: readonly string[],
): string | null {
  const index = new Map(headers.map((h) => [normalizeHeader(h), h]));
  for (const candidate of candidates) {
    const hit = index.get(normalizeHeader(candidate));
    if (hit !== undefined) return hit;
  }
  return null;
}

/** Does this file look like this profile's export? */
export function profileMatches(profile: ConnectorProfile, headers: readonly string[]): boolean {
  if (profile.signature.length === 0) return false;
  const present = new Set(headers.map(normalizeHeader));
  return profile.signature.every((s) => present.has(normalizeHeader(s)));
}

/** How many of a file's headers this profile would actually read. */
export function mappedHeaderCount(profile: ConnectorProfile, headers: readonly string[]): number {
  const claimed = new Set<string>();
  for (const object of profile.objects) {
    if (object.externalIdFrom) {
      const hit = matchHeader(object.externalIdFrom, headers);
      if (hit) claimed.add(normalizeHeader(hit));
    }
    for (const field of object.fields) {
      const hit = matchHeader(field.from, headers);
      if (hit) claimed.add(normalizeHeader(hit));
    }
  }
  return claimed.size;
}

/**
 * Pick the profile for a file, or null to fall back to inference.
 *
 * ── Why this is not just "signature matched" ─────────────────────────────────
 *
 * With 45 profiles authored independently, several satisfy each other's
 * signatures. That is not sloppiness, it is the arithmetic of a sector where
 * every case management export has a client id, a case id and a service date.
 * Four real pairs collided the first time the families were assembled:
 * Penelope with CaseWorthy, PantrySoft with Link2Feed, Fluxx with Foundant, and
 * Greater Giving's item report with Handbid's.
 *
 * The rule is COVERAGE: among profiles whose signature matches, the winner is
 * the one that would actually read the most of this file's columns. A Penelope
 * export carries Penelope's columns, so the Penelope profile reads more of them
 * than CaseWorthy's does, and it wins without anyone hand-tuning a signature
 * into artificial uniqueness.
 *
 * Signature length breaks a coverage tie (the more specific claim), and index
 * order breaks that, so the result is always deterministic. Two profiles that
 * genuinely read a file equally well are indistinguishable from the file alone,
 * and the honest response there is a stable answer plus the `knownGaps` the
 * person reads before confirming, not a coin toss that changes between runs.
 */
export function selectProfile(
  profiles: readonly ConnectorProfile[],
  headers: readonly string[],
): ConnectorProfile | null {
  const matches = profiles.filter((p) => profileMatches(p, headers));
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  let best = matches[0];
  let bestScore = mappedHeaderCount(best, headers);
  for (const candidate of matches.slice(1)) {
    const score = mappedHeaderCount(candidate, headers);
    if (
      score > bestScore ||
      (score === bestScore && candidate.signature.length > best.signature.length)
    ) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}
