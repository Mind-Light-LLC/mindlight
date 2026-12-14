/**
 * Resolve a citation to the NAME of the thing it cites.
 *
 * A `PhilCitation` carries an id and a kind, never a label, so the pill row fell
 * back to the kind name for every citation. An answer grounded in four different
 * programs therefore rendered four identical "Program" pills, which tells the
 * reader nothing about what Phil actually read.
 *
 * This resolves ids to display names from data the workspace already loads, so the
 * pills read "Watts Mobile Health Clinic" instead of "Program". It is deliberately
 * client-side: the envelope's citation union sits inside the cross-runtime mirror
 * region guarded for drift, so adding a `label` field there is an envelope contract
 * change and an Edge deploy. Resolving here needs neither and degrades safely.
 *
 * Unresolved ids keep the existing kind label, so a citation whose entity is not
 * loaded (or a kind with no name, like a knowledge chunk) renders exactly as before.
 */
import type { PhilCitation } from '@/types/philEnvelope';

/** The id a citation points at, when its kind names a workspace entity. */
export function entityIdForCitation(citation: PhilCitation): string | null {
  switch (citation.kind) {
    case 'program':
      return citation.programId;
    case 'campaign':
      return citation.campaignId;
    case 'event':
      return citation.eventId;
    case 'team':
      return citation.memberId;
    default:
      // ledger / chunk / sector / web / user and the rest either have no display
      // name or are not entities the workspace lists.
      return null;
  }
}

/** Which lookup table a citation's name should come from. */
export type PhilCitationEntityKind = 'program' | 'campaign' | 'event' | 'team';

export function entityKindForCitation(citation: PhilCitation): PhilCitationEntityKind | null {
  switch (citation.kind) {
    case 'program':
    case 'campaign':
    case 'event':
    case 'team':
      return citation.kind;
    default:
      return null;
  }
}

/** Name lookups, keyed by entity kind then id. */
export type PhilCitationNameIndex = Partial<Record<PhilCitationEntityKind, Record<string, string>>>;

/**
 * The display name for a citation, or null to keep the caller's kind label.
 * Trims and ignores blank names so an empty record never blanks a pill.
 */
export function resolveCitationName(
  citation: PhilCitation,
  index: PhilCitationNameIndex | null | undefined,
): string | null {
  if (!index) return null;
  const kind = entityKindForCitation(citation);
  const id = entityIdForCitation(citation);
  if (!kind || !id) return null;
  const name = index[kind]?.[id];
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Build a `{ id: name }` record from an arbitrary list of rows, tolerating the
 * several id / name spellings the domain payloads use. Rows that carry neither are
 * skipped rather than indexed under `undefined`.
 */
export function indexRowsByName(rows: unknown): Record<string, string> {
  if (!Array.isArray(rows)) return {};
  const out: Record<string, string> = {};
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const id = record.id ?? record.programId ?? record.campaignId ?? record.eventId;
    const name = record.name ?? record.title ?? record.full_name ?? record.fullName;
    if (typeof id !== 'string' || typeof name !== 'string') continue;
    const trimmed = name.trim();
    if (trimmed.length > 0) out[id] = trimmed;
  }
  return out;
}
