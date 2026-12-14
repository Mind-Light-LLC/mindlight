/**
 * Deterministic ACT-R / Ebbinghaus base-level activation scoring and Layer-2
 * admission helpers for stable per-org memory snapshots.
 *
 * Pure; no I/O, no `any`, no em dashes.
 */

import type { PerceiveSnapshot } from '../../skills/assist.io.ts';
import { fenceUntrusted } from '../../provenance.ts';
import type { RetrievedSource } from '../types.ts';

export interface ActrActivationInput {
  /** Number of recorded uses / references (defaults to 0). */
  readonly accessCount?: number | null;
  /** ISO timestamp or epoch ms of most recent update/use. */
  readonly lastUsedAt?: string | number | null;
  /** Optional confidence/strength boost in [0, 1]. */
  readonly strength?: number | null;
}

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Deterministic ACT-R / Ebbinghaus base-level activation score for Layer 2
 * admission: `ln(1 + accessCount) - 0.5 * ln(1 + ageWeeks * 7) + 0.25 * strength`.
 * Age is bucketed to 7-day weeks relative to `referenceEpochMs` so the score
 * never drifts hour-by-hour or day-by-day, keeping the Layer 2 KV-cache hash
 * stable across turns. Pure; never throws.
 */
export function computeActrActivation(item: ActrActivationInput, referenceEpochMs: number): number {
  const count =
    typeof item.accessCount === 'number' && Number.isFinite(item.accessCount)
      ? Math.max(0, item.accessCount)
      : 0;
  let lastMs: number | null = null;
  if (typeof item.lastUsedAt === 'number' && Number.isFinite(item.lastUsedAt)) {
    lastMs = item.lastUsedAt;
  } else if (typeof item.lastUsedAt === 'string' && item.lastUsedAt.trim().length > 0) {
    const parsed = Date.parse(item.lastUsedAt);
    if (Number.isFinite(parsed)) lastMs = parsed;
  }
  const ageWeeks =
    lastMs !== null && Number.isFinite(referenceEpochMs)
      ? Math.max(0, Math.floor((referenceEpochMs - lastMs) / MS_PER_WEEK))
      : 4;
  const strength =
    typeof item.strength === 'number' && Number.isFinite(item.strength)
      ? Math.min(1, Math.max(0, item.strength))
      : 0;
  return Math.log(1 + count) - 0.5 * Math.log(1 + ageWeeks * 7) + 0.25 * strength;
}

type SnapshotProgram = NonNullable<PerceiveSnapshot['snapshot']['programs']>[number];

/**
 * Filter active programs, optionally admit top `maxPrograms` by ACT-R activation
 * when `referenceEpochMs > 0` and recency/access signals are present, then sort
 * canonically by `(name, id)` so Layer-2 serialization stays deterministic.
 */
export function admitActiveProgramsByActr(
  programs: PerceiveSnapshot['snapshot']['programs'],
  maxPrograms: number,
  referenceEpochMs: number,
): SnapshotProgram[] {
  const programCandidates = [...(programs ?? [])].filter((p) => {
    const name = (p.name ?? '').trim();
    const status = (p.status ?? 'active').toLowerCase();
    return name.length > 0 && Boolean(p.id) && status !== 'archived' && status !== 'inactive';
  });
  const hasProgramSignals =
    referenceEpochMs > 0 &&
    programCandidates.length > maxPrograms &&
    programCandidates.some((p) => {
      const rec = p as unknown as Record<string, unknown>;
      return (
        rec.updatedAt !== undefined || rec.updated_at !== undefined || rec.accessCount !== undefined
      );
    });
  const admittedPrograms = hasProgramSignals
    ? [...programCandidates]
        .sort((a, b) => {
          const ra = a as unknown as Record<string, unknown>;
          const rb = b as unknown as Record<string, unknown>;
          const actA = computeActrActivation(
            {
              accessCount: typeof ra.accessCount === 'number' ? ra.accessCount : 0,
              lastUsedAt: (ra.updatedAt ?? ra.updated_at ?? null) as string | number | null,
            },
            referenceEpochMs,
          );
          const actB = computeActrActivation(
            {
              accessCount: typeof rb.accessCount === 'number' ? rb.accessCount : 0,
              lastUsedAt: (rb.updatedAt ?? rb.updated_at ?? null) as string | number | null,
            },
            referenceEpochMs,
          );
          if (actB !== actA) return actB - actA;
          return a.id.localeCompare(b.id);
        })
        .slice(0, maxPrograms)
    : programCandidates;

  // Canonical sort AFTER ACT-R admission so serialized order and versionHash stay deterministic.
  return admittedPrograms
    .sort((a, b) => {
      const byName = a.name.trim().toLowerCase().localeCompare(b.name.trim().toLowerCase());
      return byName !== 0 ? byName : a.id.localeCompare(b.id);
    })
    .slice(0, maxPrograms);
}

/**
 * Deterministically filter, deduplicate, and format durable organization memory
 * snippets for Layer-2 stable org memory snapshots.
 */
export function formatDurableOrgMemoryLines(
  recalled: readonly RetrievedSource[],
  expectedOrgId: string,
  maxMemories = 16,
): string[] {
  const durableMemories = [...recalled]
    .filter((source) => {
      if (source.snippet.trim().length === 0) return false;
      if (
        source.memory &&
        expectedOrgId.length > 0 &&
        source.memory.nonprofitId !== expectedOrgId
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const idA = a.memory?.id ?? '';
      const idB = b.memory?.id ?? '';
      const byId = idA.localeCompare(idB);
      return byId !== 0 ? byId : a.snippet.trim().localeCompare(b.snippet.trim());
    });
  if (durableMemories.length === 0) return [];
  const seen = new Set<string>();
  const memoryLines: string[] = [];
  const cap = Math.max(1, maxMemories);
  for (const source of durableMemories) {
    if (memoryLines.length >= cap) break;
    const snippet = source.snippet.trim();
    const key = `${source.memory?.id ?? ''}\0${snippet}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (source.untrusted) {
      const fenced = fenceUntrusted('PUBLIC WEB TEXT', snippet);
      if (fenced.length > 0) memoryLines.push(fenced);
    } else {
      const idTag = source.memory?.id ? ` (memory: ${source.memory.id})` : '';
      memoryLines.push(`- ${snippet}${idTag}`);
    }
  }
  return memoryLines;
}
