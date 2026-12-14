import { fenceUntrusted } from '../../provenance.ts';
import type {
  AgentMemoryPort,
  AwareTurnArgs,
  MemoryRecallStatus,
  RetrievedSource,
} from '../types.ts';

/**
 * Resolve the nonprofit id recall is scoped by: the explicit `args.nonprofitId` when
 * the caller threads it (the production runner does), else the baseline snapshot's
 * organization id. Returns an empty string when neither is present (recall then
 * yields nothing). Pure; never throws.
 */
export function nonprofitIdForRecall(args: AwareTurnArgs): string {
  const explicit = (args.nonprofitId ?? '').trim();
  if (explicit.length > 0) return explicit;
  return (args.baseline.snapshot.organization?.id ?? '').trim();
}

/**
 * Recall the org's prior memories via the injected port, FAIL-SOFT. Returns `[]` when
 * there is no port, no resolvable nonprofit id, the port throws, or the port returns
 * nothing. Never throws (recall must never break a turn). Defends against a port that
 * returns a non-array by coercing to `[]`. The optional `query` (the user's turn text)
 * lets a scoring port rank candidates by relevance to the current question; a port
 * that ignores it behaves exactly as before.
 */
export async function recallMemory(
  memory: AgentMemoryPort | null | undefined,
  nonprofitId: string,
  query?: string,
  userId?: string,
): Promise<RetrievedSource[]> {
  return (await recallMemoryWithStatus(memory, nonprofitId, query, userId)).sources;
}

export async function recallMemoryWithStatus(
  memory: AgentMemoryPort | null | undefined,
  nonprofitId: string,
  query?: string,
  userId?: string,
): Promise<{ sources: RetrievedSource[]; status: MemoryRecallStatus }> {
  if (!memory || nonprofitId.length === 0) return { sources: [], status: 'unavailable' };
  try {
    const recalled = await memory.recall(nonprofitId, query);
    if (!Array.isArray(recalled)) return { sources: [], status: 'failed' };
    const sources = recalled.filter((source) => memoryVisibleTo(source, nonprofitId, userId));
    return { sources, status: sources.length > 0 ? 'hit' : 'miss' };
  } catch {
    return { sources: [], status: 'failed' };
  }
}

/** Reader binding preserves admin/unowned-private authority without relabeling the owner. */
export function memoryReaderId(memory: NonNullable<RetrievedSource['memory']>): string | undefined {
  if (memory.visibility !== 'admins' && memory.visibility !== 'private') return undefined;
  const reader = memory.recalledForUserId;
  if (typeof reader !== 'string' || reader.length === 0) return undefined;
  if (memory.visibility === 'private' && memory.profileId !== null && memory.profileId !== reader)
    return undefined;
  return reader;
}

function memoryVisibleTo(source: RetrievedSource, nonprofitId: string, userId?: string): boolean {
  const memory = source.memory;
  if (memory === undefined) return true;
  if (!memory || !memory.id || memory.nonprofitId !== nonprofitId) return false;
  return memory.visibility === 'team' || (!!userId && memoryReaderId(memory) === userId);
}

/**
 * Serialize recalled memories into a bounded context block the model reads as prior
 * context, clearly labelled. Returns an empty string when there is nothing to show, so
 * the caller appends nothing. Honest framing only (it is recalled prior context, not a
 * fresh fetch); each line is the already-bounded source snippet. Untrusted rows are
 * fenced after that truncation so the markers stay intact. Pure; never throws.
 */
export function serializeRecalled(recalled: RetrievedSource[]): string {
  const lines: string[] = [];
  for (const source of recalled) {
    const snippet = source.snippet.trim();
    if (snippet.length === 0) continue;
    if (source.untrusted) {
      const fenced = fenceUntrusted('PUBLIC WEB TEXT', snippet);
      if (fenced.length > 0) {
        lines.push(fenced);
        if (source.memory) lines.push(`  Memory metadata: ${JSON.stringify(source.memory)}`);
      }
      continue;
    }
    lines.push(`- ${snippet}`);
    if (source.memory) lines.push(`  Memory metadata: ${JSON.stringify(source.memory)}`);
  }
  if (lines.length === 0) return '';
  return [
    'Recalled prior context (durable memory about this organization from earlier; ' +
      'use it as background only, and still cite live data for any specific claim):',
    ...lines,
  ].join('\n');
}
