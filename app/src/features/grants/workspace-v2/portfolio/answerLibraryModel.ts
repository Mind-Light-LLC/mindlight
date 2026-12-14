import {
  GRANT_ANSWER_SOURCE_TYPE,
  isCurrentKnowledgeRow,
  type AnswerSupersedeKind,
  type CitedEvidence,
} from '../../types/grantKbProvenance';

/** One captured grant answer as the library lens renders it. */
export interface AnswerLibraryEntry {
  id: string;
  label: string;
  text: string;
  supersededAt: string | null;
  supersedeKind: AnswerSupersedeKind | null;
  updatedAt?: string | null;
  wordCount?: number;
  reuseCount?: number;
  stale?: boolean;
}

export const SIX_MONTHS_MS = 183 * 24 * 60 * 60 * 1000;

/**
 * Board 34 rule: stale answers are flagged after six months (~183 days).
 */
export function isAnswerStale(
  updatedAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!updatedAt || typeof updatedAt !== 'string') return false;
  const ts = Date.parse(updatedAt.trim());
  if (Number.isNaN(ts)) return false;
  return now.getTime() - ts >= SIX_MONTHS_MS;
}

/** Provenance shown in the detail panel when the KB row's metadata supports it. */
export interface AnswerProvenance {
  /** Phil-cited passages (grant-kb-capture path). */
  citedEvidence: CitedEvidence[];
  /** Application the answer was captured from (grant-kb-capture path). */
  applicationId: string | null;
  /** Funder question: grant-kb-capture writes `funder_question`; past-grant-upload writes `question`. */
  funderQuestion: string | null;
  /** True when the row came from a past-grant upload (captured_from === 'past_grant_upload'). */
  isImported: boolean;
  /** File the answer was extracted from (past-grant-upload path). */
  fileInfo: { fileName: string; fileId: string } | null;
  /** Funder section name (past-grant-upload path). */
  section: string | null;
}

/**
 * Parse KB row metadata defensively. Returns null when no recognisable provenance is present.
 * Rejects array metadata, blank IDs/labels, and non-object values.
 * Maps both grant-kb-capture fields (cited_evidence, application_id, funder_question)
 * and past-grant-upload fields (captured_from, question, file_id, file_name, section).
 */
export function parseAnswerProvenance(metadata: unknown): AnswerProvenance | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const m = metadata as Record<string, unknown>;

  const rawEvidence = m['cited_evidence'];
  const citedEvidence: CitedEvidence[] = [];
  if (Array.isArray(rawEvidence)) {
    for (const item of rawEvidence) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const e = item as Record<string, unknown>;
      const label = typeof e['label'] === 'string' ? e['label'].trim() : '';
      const source_type = typeof e['source_type'] === 'string' ? e['source_type'].trim() : '';
      if (!label || !source_type) continue;
      citedEvidence.push({
        label,
        source_type,
        source_id: typeof e['source_id'] === 'string' ? e['source_id'] : undefined,
        snippet: typeof e['snippet'] === 'string' ? e['snippet'] : undefined,
      });
    }
  }

  const applicationId =
    typeof m['application_id'] === 'string' && m['application_id'].trim()
      ? m['application_id'].trim()
      : null;

  // grant-kb-capture writes funder_question; past-grant-upload writes question
  const funderQuestion =
    (typeof m['funder_question'] === 'string' && m['funder_question'].trim()
      ? m['funder_question'].trim()
      : null) ??
    (typeof m['question'] === 'string' && m['question'].trim() ? m['question'].trim() : null);

  const isImported = m['captured_from'] === 'past_grant_upload';

  const fileInfo =
    typeof m['file_name'] === 'string' &&
    m['file_name'].trim() &&
    typeof m['file_id'] === 'string' &&
    m['file_id'].trim()
      ? { fileName: m['file_name'].trim(), fileId: m['file_id'].trim() }
      : null;

  const section =
    typeof m['section'] === 'string' && m['section'].trim() ? m['section'].trim() : null;

  const hasContent =
    citedEvidence.length > 0 ||
    applicationId !== null ||
    funderQuestion !== null ||
    isImported ||
    fileInfo !== null ||
    section !== null;

  if (!hasContent) return null;
  return {
    citedEvidence,
    applicationId,
    funderQuestion,
    isImported,
    fileInfo,
    section,
  };
}

interface KbRowLike {
  id?: string;
  label?: string | null;
  content?: string | null;
  source_type?: string | null;
  superseded_at?: string | null;
  supersede_kind?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  metadata?: unknown;
}

function asKind(value: string | null | undefined): AnswerSupersedeKind | null {
  return value === 'superseded' || value === 'abandoned' ? value : null;
}

function extractReuseCount(metadata: unknown): number {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return 0;
  const m = metadata as Record<string, unknown>;
  if (typeof m['reuse_count'] === 'number' && Number.isFinite(m['reuse_count'])) {
    return Math.max(0, Math.floor(m['reuse_count']));
  }
  if (Array.isArray(m['reused_in'])) {
    return m['reused_in'].length;
  }
  return 0;
}

export function toAnswerLibraryEntry(
  row: KbRowLike,
  now: Date = new Date(),
): AnswerLibraryEntry | null {
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const text = typeof row.content === 'string' ? row.content.trim() : '';
  if (!id || !text) return null;
  const isCurrent = isCurrentKnowledgeRow(row);
  const updatedAt =
    typeof row.updated_at === 'string' && row.updated_at.trim()
      ? row.updated_at.trim()
      : typeof row.created_at === 'string' && row.created_at.trim()
        ? row.created_at.trim()
        : null;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const reuseCount = extractReuseCount(row.metadata);
  return {
    id,
    label: typeof row.label === 'string' && row.label.trim() ? row.label.trim() : 'Past answer',
    text,
    supersededAt: isCurrent ? null : (row.superseded_at ?? null),
    supersedeKind: isCurrent ? null : asKind(row.supersede_kind),
    updatedAt,
    wordCount,
    reuseCount,
    stale: isCurrent && isAnswerStale(updatedAt, now),
  };
}

export function grantAnswerEntries(rows: unknown, now: Date = new Date()): AnswerLibraryEntry[] {
  if (!Array.isArray(rows)) return [];
  const out: AnswerLibraryEntry[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as KbRowLike;
    if (row.source_type !== GRANT_ANSWER_SOURCE_TYPE) continue;
    const entry = toAnswerLibraryEntry(row, now);
    if (entry) out.push(entry);
  }
  return out.reverse();
}

/**
 * Build a map of entry id -> parsed provenance for all rows in the same pass as
 * grantAnswerEntries. Omits entries whose metadata parses to null.
 */
export function buildProvenanceMap(rows: unknown): Map<string, AnswerProvenance> {
  const map = new Map<string, AnswerProvenance>();
  if (!Array.isArray(rows)) return map;
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as KbRowLike;
    if (row.source_type !== GRANT_ANSWER_SOURCE_TYPE) continue;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    if (!id) continue;
    const provenance = parseAnswerProvenance(row.metadata);
    if (provenance) map.set(id, provenance);
  }
  return map;
}

export function matchesLibraryQuery(entry: AnswerLibraryEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return entry.label.toLowerCase().includes(q) || entry.text.toLowerCase().includes(q);
}

export function partitionLibrary(entries: AnswerLibraryEntry[]): {
  current: AnswerLibraryEntry[];
  history: AnswerLibraryEntry[];
} {
  const current: AnswerLibraryEntry[] = [];
  const history: AnswerLibraryEntry[] = [];
  for (const entry of entries) {
    if (entry.supersededAt) history.push(entry);
    else current.push(entry);
  }
  return { current, history };
}
