import type { ConnectorProfile } from '../profile.ts';
import { mappedHeaderCount, normalizeHeader, profileMatches } from '../profile.ts';
import { CORPUS, familyOfProfile, profilesForConnectors } from './corpus.ts';
import { DELIVERY_FAMILIES, type Family } from './archetypes.ts';
import type { DeriveInput, Provenance } from './types.ts';

/**
 * Choosing which profiles are allowed to speak about an organisation.
 *
 * `selectProfile` in `profile.ts` picks the ONE profile that best explains a
 * file, because an import has to commit to a single mapping. Derivation wants
 * the opposite: every profile with something credible to say, because a
 * descriptor is assembled from the union of what several tools record.
 */

export interface EvidenceSet {
  profiles: readonly ConnectorProfile[];
  /** How much the set as a whole is worth trusting. */
  provenance: Provenance;
  /** The family that should shape the program model, or null if none applies. */
  family: Family | null;
  /** Sentences about the evidence itself, carried into the draft's gaps. */
  notes: readonly string[];
}

/** A profile has to read at least this many of their columns to count as a guess. */
const MIN_OVERLAP_FOR_INFERENCE = 3;

/**
 * Build the evidence set from whatever the caller has: a real export, a list of
 * tools they say they run, or neither.
 *
 * The three tiers are deliberately not blended. A signature match is a
 * statement that we have seen this exact export before; a header overlap is a
 * guess that happens to be right often. Reporting them at one strength would
 * put the same confidence on both in a review screen, which is precisely the
 * failure the profile format was written to avoid.
 */
export function buildEvidenceSet(input: DeriveInput): EvidenceSet {
  const headers = input.headers ?? [];
  const notes: string[] = [];

  const named = profilesForConnectors(input.connectors ?? []);
  const signatureMatched =
    headers.length > 0 ? CORPUS.filter((p) => profileMatches(p, headers)) : [];

  const authored = dedupe([...signatureMatched, ...named]);
  if (authored.length > 0) {
    return finish(authored, 'authored', notes);
  }

  if (headers.length > 0) {
    const overlapping = CORPUS.map((profile) => ({
      profile,
      score: mappedHeaderCount(profile, headers),
    }))
      .filter((entry) => entry.score >= MIN_OVERLAP_FOR_INFERENCE)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.profile);

    if (overlapping.length > 0) {
      notes.push(
        'No connector profile recognised this export, so every field below is a guess ' +
          'from column names. Confirm each one before relying on it.',
      );
      return finish(overlapping, 'inferred', notes);
    }
  }

  notes.push(
    input.connectors?.length || headers.length
      ? 'Nothing in the profile corpus matched what was provided, so this draft is a ' +
          'blank starting point rather than a reading of their systems.'
      : 'No export and no connector list was provided, so this draft carries family ' +
          'defaults only.',
  );
  return { profiles: [], provenance: 'archetype', family: null, notes };
}

function finish(
  profiles: readonly ConnectorProfile[],
  provenance: Provenance,
  notes: string[],
): EvidenceSet {
  return { profiles, provenance, family: pickFamily(profiles, notes), notes };
}

function dedupe(profiles: readonly ConnectorProfile[]): readonly ConnectorProfile[] {
  const seen = new Set<ConnectorProfile>();
  const out: ConnectorProfile[] = [];
  for (const profile of profiles) {
    if (seen.has(profile)) continue;
    seen.add(profile);
    out.push(profile);
  }
  return out;
}

/**
 * Which family shapes the program model.
 *
 * Delivery families win outright over fundraising ones whenever any is present,
 * rather than by counting. An organisation that hands over a Bloomerang export
 * and one Apricot export has ten donor-shaped profiles and one case-shaped
 * profile matched, and a majority vote would describe their PROGRAM using their
 * CRM. The single casework file is the only evidence in the set that is about
 * program delivery at all, so it decides.
 */
export function pickFamily(profiles: readonly ConnectorProfile[], notes: string[]): Family | null {
  const counts = new Map<Family, number>();
  for (const profile of profiles) {
    const family = familyOfProfile(profile);
    if (!family) continue;
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  if (counts.size === 0) return null;

  const delivery = [...counts.entries()].filter(([family]) => DELIVERY_FAMILIES.includes(family));
  const pool = delivery.length > 0 ? delivery : [...counts.entries()];

  if (delivery.length === 0) {
    notes.push(
      'Every system recognised here is a fundraising or finance tool. The program ' +
        'shape below is a default, because none of their exports describes service delivery.',
    );
  }

  pool.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return pool[0][0];
}

/** Their headers that no profile in the evidence set would read. */
export function unclaimedFrom(
  headers: readonly string[],
  claimed: ReadonlySet<string>,
): readonly string[] {
  const seen = new Set<string>();
  return headers.filter((header) => {
    const key = normalizeHeader(header);
    if (!key || claimed.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
