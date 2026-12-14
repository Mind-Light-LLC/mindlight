/**
 * Memory candidates from a browser answer (cell G4). Facts read on a portal are
 * written as `phil_memory_entries` candidates with provenance (URL, screenshot
 * key, time) and need a person's confirmation before they become trusted.
 * Pure. No `any`, no em dashes.
 */

import { isOnPortalDomains } from './guards.ts';
import type { PortalRow, RunnerStep } from './types.ts';

/** A `phil_memory_entries` candidate. Never trusted: a person confirms it first. */
export type MemoryCandidateInsert = {
  nonprofit_id: string;
  assistant_key: 'phil';
  profile_id: string;
  memory_type: 'semantic';
  scope: 'nonprofit';
  status: 'candidate';
  visibility: 'team';
  content: string;
  confidence: number;
  provided_or_inferred: 'inferred';
  observed_at: string;
  fingerprint: string;
  source_refs: Record<string, unknown>[];
  structured_payload: Record<string, unknown>;
};

export interface Provenance {
  url: string;
  screenshotKey: string | null;
  observedAt: string;
}

/** The last ok read on the portal: where an answer was seen. Null when none. */
export function provenanceFor(
  steps: readonly RunnerStep[],
  portal: PortalRow,
  observedAt: string,
): Provenance | null {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const s = steps[i];
    if (s.outcome === 'ok' && isOnPortalDomains(s.url, portal.domains)) {
      return { url: s.url, screenshotKey: s.screenshot_key, observedAt };
    }
  }
  return null;
}

function factText(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

/**
 * One candidate per answered key (the requested keys when given, else every
 * scalar the runner returned). Content says where it was read; the payload
 * carries URL, screenshot key and time. No provenance, no candidate.
 */
export function buildMemoryCandidates(input: {
  answer: Record<string, unknown> | null;
  answerKeys: string[] | null;
  nonprofitId: string;
  profileId: string;
  portal: PortalRow;
  provenance: Provenance | null;
  jobId: string;
  sessionId: string;
  fingerprint: (text: string) => string;
}): MemoryCandidateInsert[] {
  const { answer, provenance, portal } = input;
  if (!answer || !provenance) return [];
  const keys = input.answerKeys ?? Object.keys(answer);
  const rows: MemoryCandidateInsert[] = [];
  for (const key of keys.slice(0, 50)) {
    const value = factText(answer[key]);
    if (!value) continue;
    const clipped = value.slice(0, 1000);
    const content = `${key}: ${clipped} (read on ${portal.display_name}, ${provenance.url})`;
    rows.push({
      nonprofit_id: input.nonprofitId,
      assistant_key: 'phil',
      profile_id: input.profileId,
      memory_type: 'semantic',
      scope: 'nonprofit',
      status: 'candidate',
      visibility: 'team',
      content,
      confidence: 0.5,
      provided_or_inferred: 'inferred',
      observed_at: provenance.observedAt,
      fingerprint: input.fingerprint(`phil_browser:${portal.portal_key}:${key}:${clipped}`),
      source_refs: [
        {
          source: 'phil_browser',
          url: provenance.url,
          screenshot_key: provenance.screenshotKey,
          observed_at: provenance.observedAt,
          job_id: input.jobId,
          session_id: input.sessionId,
        },
      ],
      structured_payload: {
        source: 'phil_browser_answer',
        portal_key: portal.portal_key,
        key,
        value: clipped,
        needs_confirmation: true,
      },
    });
  }
  return rows;
}
