import type { CanonicalObjectName } from '../schema/types.ts';
import type { ConnectorProfile } from '../profile.ts';
import { normalizeHeader } from '../profile.ts';
import { AUCTION_PROFILES } from '../profiles/auction.ts';
import { BOOKS_PROFILES } from '../profiles/books.ts';
import { CASEWORK_PROFILES } from '../profiles/casework.ts';
import { CRM_PROFILES } from '../profiles/crm.ts';
import { FOOD_PROFILES } from '../profiles/food.ts';
import { FUNDING_PROFILES } from '../profiles/funding.ts';
import { GATHERING_PROFILES } from '../profiles/gatherings.ts';
import { GIVING_PROFILES } from '../profiles/giving.ts';
import { SERVICE_PROFILES } from '../profiles/services.ts';
import type { Family } from './archetypes.ts';

/**
 * The profile corpus, read as evidence rather than as mappings.
 *
 * `intake.ts` uses a profile to answer "which column fills which field for THIS
 * file". This module asks the corpus a different question: across every tool we
 * have mapped, what do nonprofit systems actually record? That reduction is
 * what makes a descriptor derivable instead of interviewed.
 *
 * Everything here is a pure function over profile data. Nothing reads a file,
 * a database, or a clock.
 */

/**
 * Family membership, indexed by profile identity rather than by connector key.
 *
 * A connector key is NOT unique across families: `primarius` appears in `food`
 * as a receipts export and in `services` as a distribution export, because the
 * same product emits both and they mean different things. Keying this by
 * connector alone would silently file one of them under the wrong family and
 * hand a food bank the wrong confidentiality default.
 */
const FAMILY_GROUPS: readonly (readonly [Family, readonly ConnectorProfile[]])[] = [
  ['auction', AUCTION_PROFILES],
  ['books', BOOKS_PROFILES],
  ['casework', CASEWORK_PROFILES],
  ['crm', CRM_PROFILES],
  ['food', FOOD_PROFILES],
  ['funding', FUNDING_PROFILES],
  ['gatherings', GATHERING_PROFILES],
  ['giving', GIVING_PROFILES],
  ['services', SERVICE_PROFILES],
];

const FAMILY_BY_PROFILE = new Map<ConnectorProfile, Family>();
for (const [family, profiles] of FAMILY_GROUPS) {
  for (const profile of profiles) {
    // First family wins. CRM_PROFILES already contains the platform and
    // midmarket sub-lists, so a profile reached twice is the same object and
    // the same family; this guard only matters if a future group double-lists.
    if (!FAMILY_BY_PROFILE.has(profile)) FAMILY_BY_PROFILE.set(profile, family);
  }
}

/** Every authored profile, in family order. */
export const CORPUS: readonly ConnectorProfile[] = FAMILY_GROUPS.flatMap(([, list]) => list);

export function familyOfProfile(profile: ConnectorProfile): Family | null {
  return FAMILY_BY_PROFILE.get(profile) ?? null;
}

/** Every profile belonging to any of the given connector keys. */
export function profilesForConnectors(keys: readonly string[]): readonly ConnectorProfile[] {
  const wanted = new Set(keys.map((k) => k.trim().toLowerCase()).filter(Boolean));
  if (wanted.size === 0) return [];
  return CORPUS.filter((p) => wanted.has(p.connector.toLowerCase()));
}

/** A canonical object, and which connectors were seen emitting it. */
export interface ObjectEvidence {
  object: CanonicalObjectName;
  connectors: readonly string[];
}

export function objectsEmitted(profiles: readonly ConnectorProfile[]): readonly ObjectEvidence[] {
  const byObject = new Map<CanonicalObjectName, Set<string>>();
  for (const profile of profiles) {
    for (const mapping of profile.objects) {
      const seen = byObject.get(mapping.object) ?? new Set<string>();
      seen.add(profile.connector);
      byObject.set(mapping.object, seen);
    }
  }
  return [...byObject.entries()].map(([object, connectors]) => ({
    object,
    connectors: [...connectors].sort(),
  }));
}

/** One canonical field, the headers that fill it, and who says so. */
export interface FieldEvidence {
  field: string;
  /** Source headers, in the order profiles list them: best guess first. */
  headers: readonly string[];
  connectors: readonly string[];
}

/**
 * Which canonical fields the given profiles fill on one object, and from which
 * source headers. The header list is the sector's own vocabulary for that fact,
 * which is what lets a derived descriptor label a field in an organisation's
 * words rather than in ours.
 */
export function fieldsFilledOn(
  profiles: readonly ConnectorProfile[],
  object: CanonicalObjectName,
): readonly FieldEvidence[] {
  const headers = new Map<string, string[]>();
  const connectors = new Map<string, Set<string>>();
  for (const profile of profiles) {
    for (const mapping of profile.objects) {
      if (mapping.object !== object) continue;
      for (const field of mapping.fields) {
        const list = headers.get(field.to) ?? [];
        for (const header of field.from) {
          if (!list.some((h) => normalizeHeader(h) === normalizeHeader(header))) {
            list.push(header);
          }
        }
        headers.set(field.to, list);
        const who = connectors.get(field.to) ?? new Set<string>();
        who.add(profile.connector);
        connectors.set(field.to, who);
      }
    }
  }
  return [...headers.entries()].map(([field, list]) => ({
    field,
    headers: list,
    connectors: [...(connectors.get(field) ?? [])].sort(),
  }));
}

/** One value a canonical field is known to take, and who says so. */
export interface ValueEvidence {
  value: string;
  connectors: readonly string[];
}

/**
 * The value vocabulary a canonical field is known to carry.
 *
 * Two things in a profile state a value rather than a column: a `default`,
 * which is a fact the export asserts by existing ("every row of this file is a
 * referral"), and an `enum` transform, whose targets are the canonical values a
 * source vocabulary was mapped onto.
 *
 * This is the ONLY vocabulary the corpus can give. A profile records that a
 * column called "Service Name" fills `service_type`; it never records what that
 * organisation typed into it. Real service vocabularies come from sampled rows,
 * which is why `DeriveInput.sampleValues` exists and why a draft built without
 * it carries a gap saying so.
 */
export function valueVocabulary(
  profiles: readonly ConnectorProfile[],
  field: string,
): readonly ValueEvidence[] {
  const byValue = new Map<string, Set<string>>();
  const add = (value: unknown, connector: string) => {
    if (typeof value !== 'string') return;
    const trimmed = value.trim();
    if (!trimmed) return;
    const who = byValue.get(trimmed) ?? new Set<string>();
    who.add(connector);
    byValue.set(trimmed, who);
  };
  for (const profile of profiles) {
    for (const mapping of profile.objects) {
      for (const mapped of mapping.fields) {
        if (mapped.to !== field) continue;
        add(mapped.default, profile.connector);
        for (const transform of mapped.transforms ?? []) {
          if (transform.kind !== 'enum') continue;
          for (const target of Object.values(transform.values)) {
            add(target, profile.connector);
          }
        }
      }
    }
  }
  return [...byValue.entries()]
    .map(([value, connectors]) => ({ value, connectors: [...connectors].sort() }))
    .sort((a, b) => b.connectors.length - a.connectors.length || a.value.localeCompare(b.value));
}

/**
 * Every source header the given profiles would read, normalized. Used to decide
 * which of an organisation's own headers nothing claimed, which is where their
 * custom fields come from.
 */
export function claimedHeaders(profiles: readonly ConnectorProfile[]): ReadonlySet<string> {
  const claimed = new Set<string>();
  for (const profile of profiles) {
    for (const mapping of profile.objects) {
      for (const header of mapping.externalIdFrom ?? []) claimed.add(normalizeHeader(header));
      for (const field of mapping.fields) {
        for (const header of field.from) claimed.add(normalizeHeader(header));
      }
    }
  }
  return claimed;
}

/** The `knownGaps` sentences of the given profiles, deduplicated, in order. */
export function gapsOf(profiles: readonly ConnectorProfile[]): readonly string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const profile of profiles) {
    for (const gap of profile.knownGaps ?? []) {
      if (seen.has(gap)) continue;
      seen.add(gap);
      out.push(gap);
    }
  }
  return out;
}
