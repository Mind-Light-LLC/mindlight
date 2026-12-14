/**
 * Resolve a memory entry's provenance, channel, actor attribution, and clean
 * display text: did the org provide this, or did Phil infer it, who updated it
 * last, and where did it come from (iMessage, Workspace, Imported AI, etc.)?
 * Pure + unit-tested.
 */
import type { MemoryEntry, TeamMember } from '../types';
import type { MemoryProvenance } from '../knowledgeHubTokens';

const PROVIDED_SIGNAL =
  /(user|stated|manual|console|correction|human|self[- ]?reported|told|external_agent|agent_import)/;
const INFERRED_SIGNAL =
  /(phil|derived|inferred|consolidat|extract|auto|990|irs|website|scout|import|public)/;

export type MemorySourceChannel =
  'imessage' | 'sms' | 'whatsapp' | 'workspace' | 'imported_agent' | 'registry' | 'unknown';

export interface MemoryAttribution {
  actorName: string | null;
  channel: MemorySourceChannel;
  channelLabel: string;
  updatedAt: string | null;
  scopeLabel: 'Shared with team' | 'Only me';
  summaryLine: string;
}

export function resolveMemoryProvenance(entry: MemoryEntry): MemoryProvenance {
  const stamped = (entry.provided_or_inferred || '').toLowerCase();
  if (stamped === 'provided' || stamped === 'inferred') return stamped;

  const sp = entry.structured_payload || {};
  if (sp.corrected_by || sp.corrected_from_memory_id || sp.imported_from) return 'provided';

  const sourceClass = String(sp.source_class ?? '').toLowerCase();
  if (PROVIDED_SIGNAL.test(sourceClass)) return 'provided';
  if (INFERRED_SIGNAL.test(sourceClass)) return 'inferred';

  const sources = (entry.source_refs || [])
    .map((ref) => String(ref?.source ?? '').toLowerCase())
    .join(' ');
  if (PROVIDED_SIGNAL.test(sources)) return 'provided';
  if (INFERRED_SIGNAL.test(sources)) return 'inferred';

  return 'unknown';
}

/** When did Phil learn or last update this? Prefers updated_at / observed_at, then created_at. */
export function memoryLearnedAt(entry: MemoryEntry): string | null {
  return entry.observed_at || entry.updated_at || entry.created_at || null;
}

/**
 * Strip raw external web-scraper tails ("Public web & history findings: # VERBATIM...")
 * so dossier rows read as clean atomic organizational facts instead of scraper dumps.
 */
export function sanitizeFactDisplayText(raw: string | null | undefined): string {
  const text = (raw ?? '').trim();
  if (!text) return '';
  const withoutWebDump = text
    .replace(/\s*Public web & history findings:[\s\S]*$/i, '')
    .replace(/\s*\(EIN 00-0000000\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutWebDump || text;
}

export function resolveMemoryChannel(entry: MemoryEntry): {
  channel: MemorySourceChannel;
  label: string;
} {
  const sp = entry.structured_payload || {};
  const importedFrom = typeof sp.imported_from === 'string' ? sp.imported_from.trim() : '';
  if (importedFrom) {
    return { channel: 'imported_agent', label: `Imported from ${importedFrom}` };
  }
  const rawChannel = String(sp.channel ?? '').toLowerCase();
  const sources = (entry.source_refs || [])
    .map((ref) => String(ref?.source ?? '').toLowerCase())
    .join(' ');
  const combined = `${rawChannel} ${sources}`;

  if (combined.includes('imessage')) return { channel: 'imessage', label: 'via iMessage' };
  if (combined.includes('whatsapp')) return { channel: 'whatsapp', label: 'via WhatsApp' };
  if (combined.includes('sms')) return { channel: 'sms', label: 'via SMS' };
  if (combined.includes('import') || combined.includes('external_agent')) {
    return { channel: 'imported_agent', label: 'Imported memory' };
  }
  if (combined.includes('irs') || combined.includes('990') || combined.includes('dossier')) {
    return { channel: 'registry', label: 'Public 990 record' };
  }
  if (
    combined.includes('web') ||
    combined.includes('console') ||
    combined.includes('workspace') ||
    sp.corrected_by
  ) {
    return { channel: 'workspace', label: 'in Workspace' };
  }
  return { channel: 'unknown', label: 'Workspace memory' };
}

export function resolveMemoryActorName(
  entry: MemoryEntry,
  team: readonly TeamMember[] = [],
): string | null {
  const sp = entry.structured_payload || {};
  for (const key of ['updated_by_name', 'actor_name', 'corrected_by_name', 'author_name']) {
    const val = sp[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  const actorId =
    (typeof sp.corrected_by === 'string' && sp.corrected_by) ||
    (typeof sp.updated_by === 'string' && sp.updated_by) ||
    entry.approved_by ||
    entry.profile_id ||
    null;
  if (actorId && team.length > 0) {
    const match = team.find((m) => m.profile_id === actorId || m.id === actorId);
    const name = match?.full_name || match?.profiles?.full_name;
    if (name && name.trim().length > 0) return name.trim();
  }
  return null;
}

export function resolveMemoryAttribution(
  entry: MemoryEntry,
  team: readonly TeamMember[] = [],
): MemoryAttribution {
  const actorName = resolveMemoryActorName(entry, team);
  const { channel, label: channelLabel } = resolveMemoryChannel(entry);
  const updatedAt = entry.updated_at || entry.observed_at || entry.created_at || null;
  const isPrivate = entry.scope === 'user' || entry.visibility === 'private';
  const scopeLabel = isPrivate ? 'Only me' : 'Shared with team';

  const parts: string[] = [];
  if (actorName) {
    parts.push(
      channel !== 'unknown' ? `Updated by ${actorName} ${channelLabel}` : `Updated by ${actorName}`,
    );
  } else if (channel !== 'unknown') {
    parts.push(channelLabel.startsWith('via ') ? `Captured ${channelLabel}` : channelLabel);
  } else {
    const prov = resolveMemoryProvenance(entry);
    parts.push(prov === 'provided' ? 'You told Phil' : 'Phil noted');
  }
  parts.push(scopeLabel);

  return {
    actorName,
    channel,
    channelLabel,
    updatedAt,
    scopeLabel,
    summaryLine: parts.join(' · '),
  };
}
