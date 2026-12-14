/**
 * Attach approved memories to live entities, then leave unmatched ones as notes.
 *
 * A memory that names a person belongs on that person's page, even if the facet
 * classifier would have filed it under "working" or "other". Longest matchKey
 * wins so "Ada Iyer" beats a shorter token. Keys shorter than 4 characters are
 * ignored (they false-positive).
 *
 * Pure. Deterministic. No I/O.
 */
import { classifyMemoryFacet } from '../memories/memoryFacets';
import { resolveMemoryProvenance, sanitizeFactDisplayText } from '../memories/memoryProvenance';
import type { MemoryEntry } from '../types';
import type { BokEntity, BokEntitySection } from './bokEntityTypes';

const MIN_KEY = 4;
const APPROVED = new Set(['approved', 'active']);

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function haystack(entry: MemoryEntry): string {
  const sp = entry.structured_payload || {};
  const subject = typeof sp.subject === 'string' ? sp.subject : '';
  return `${entry.content || ''} ${subject}`.replace(/_/g, ' ');
}

function keyHits(hay: string, key: string): boolean {
  if (key.trim().length < MIN_KEY) return false;
  return new RegExp(`\\b${escapeRegExp(key.trim())}\\b`, 'i').test(hay);
}

/** Best live entity for this memory, or null. */
export function matchEntityForMemory(
  entities: readonly BokEntity[],
  entry: MemoryEntry,
): BokEntity | null {
  const hay = haystack(entry);
  let best: BokEntity | null = null;
  let bestLen = 0;
  for (const entity of entities) {
    const key = entity.matchKey?.trim() || '';
    if (!keyHits(hay, key)) continue;
    if (key.length > bestLen) {
      best = entity;
      bestLen = key.length;
    }
  }
  return best;
}

function noteEntity(entry: MemoryEntry): BokEntity | null {
  const content = sanitizeFactDisplayText(entry.content);
  if (!content) return null;
  const provenance = resolveMemoryProvenance(entry);
  return {
    id: `note:${entry.id}`,
    kind: 'note',
    title: content.length > 72 ? `${content.slice(0, 72).trim()}…` : content,
    subtitle: provenance === 'unknown' ? 'On file' : null,
    blurb: content,
    imageUrl: null,
    fields: [{ label: 'Note', value: content }],
    source: 'memory',
    provenance: provenance === 'unknown' ? null : provenance,
    memoryId: entry.id,
    entityVersion: entry.entity_version ?? null,
    matchKey: null,
    memoryIds: [entry.id],
  };
}

/**
 * Clone sections, attach matching memories, append unmatched as notes in the
 * memory's classified facet. Input sections are not mutated.
 */
export function attachEntityMemories(
  sections: readonly BokEntitySection[],
  approvedEntries: readonly MemoryEntry[],
): BokEntitySection[] {
  const usable = approvedEntries.filter((entry) => APPROVED.has(entry.status || ''));
  const cloned: BokEntitySection[] = sections.map((section) => ({
    ...section,
    entities: section.entities.map((entity) => ({ ...entity, memoryIds: [...entity.memoryIds] })),
  }));
  const live = cloned.flatMap((section) => section.entities);
  const claimed = new Set<string>();

  for (const entry of usable) {
    const match = matchEntityForMemory(live, entry);
    if (!match || !entry.id) continue;
    if (!match.memoryIds.includes(entry.id)) match.memoryIds.push(entry.id);
    claimed.add(entry.id);
  }

  for (const entry of usable) {
    if (!entry.id || claimed.has(entry.id)) continue;
    const note = noteEntity(entry);
    if (!note) continue;
    const facet = classifyMemoryFacet(entry);
    const section = cloned.find((candidate) => candidate.id === facet);
    if (section) section.entities.push(note);
  }

  return cloned;
}
