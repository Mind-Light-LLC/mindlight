/**
 * philDraftSession: the pure model behind "Draft with Phil".
 *
 * One Phil draft session is shared by the writing sheet (which shows the draft
 * arriving) and the Data Library rail (which lights the sources Phil cited).
 * Everything here is a pure function over that session so both surfaces read
 * the same numbers: source 2 in the sheet is source 2 in the rail.
 *
 * No React, no I/O, no em dashes.
 */

export interface LibraryItem {
  id: string;
  label: string;
  text: string;
  preview?: string;
  sourceLabel: string;
}

/**
 * Where a draft session is.
 *   rest     : nothing asked of Phil for this section.
 *   reading  : the turn is open; no progress frame has arrived yet.
 *   writing  : the runtime reported progress (a plan, a step, a tool); Phil is drafting.
 *   ready    : a grounded draft is on the sheet awaiting Keep or Regenerate.
 *   need     : Phil stopped and said what it needs before it can write.
 */
export type PhilDraftPhase = 'rest' | 'reading' | 'writing' | 'ready' | 'need';

/** One citation as the sheet and the rail both render it: numbered, labelled, keyed. */
export interface PhilDraftMark {
  /** 1-based, stable for the life of the draft. */
  n: number;
  label: string;
  snippet: string;
  /** The typed citation off the envelope, when the producer carried one. */
  raw: unknown;
}

export interface ProgressFrameLike {
  type: string;
  payload?: Record<string, unknown> | null;
}

function firstString(...values: unknown[]): string | null {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/** `read_mission_ledger` -> `read mission ledger`. Runtime tool names are code. */
function humanizeToolName(name: string): string {
  return (
    name
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      // The pill already says "reading"; "reading: read mission ledger" says it twice.
      .replace(/^(read|load|fetch|get|search|list)\s+/, '')
  );
}

/**
 * The line the status pill shows for a runtime progress frame, or null when the
 * frame carries nothing a person needs to read (a tool_end, an empty payload).
 */
export function progressLabel(frame: ProgressFrameLike): string | null {
  const p = frame.payload ?? {};
  switch (frame.type) {
    case 'plan_v1':
      return 'Phil is planning the draft';
    case 'step_v1': {
      const label = firstString(p.label, p.title, p.text, p.name);
      return label ? `Phil is ${label.charAt(0).toLowerCase()}${label.slice(1)}` : null;
    }
    case 'tool_start': {
      const tool = firstString(p.label, p.name, p.tool, p.toolName);
      return tool ? `Phil is reading: ${humanizeToolName(tool)}` : 'Phil is reading your record';
    }
    default:
      return null;
  }
}

/** The status pill copy for a phase when no finer progress line is available. */
export function phaseLabel(phase: PhilDraftPhase, marks: readonly PhilDraftMark[]): string {
  switch (phase) {
    case 'reading':
      return 'Phil is reading your library';
    case 'writing':
      return 'Phil is writing';
    case 'ready':
      return marks.length === 1
        ? 'Draft ready, 1 source cited'
        : `Draft ready, ${marks.length} sources cited`;
    case 'need':
      return 'Phil needs one thing';
    default:
      return '';
  }
}

interface CitationLike {
  label: string;
  snippet: string;
  raw?: unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * A stable key for de-duplicating citations. Two citations of the same row are
 * one source; the draft should not read "cited 4 sources" when it leaned on the
 * mission statement four times.
 */
export function citationKey(c: CitationLike): string {
  const raw = asRecord(c.raw);
  if (raw) {
    const kind = typeof raw.kind === 'string' ? raw.kind : '';
    const id = firstString(
      raw.programId,
      raw.outcomeId,
      raw.rowId,
      raw.chunkId,
      raw.opportunityId,
      raw.foundationId,
      raw.messageId,
      raw.entryId,
    );
    if (kind && id) return `${kind}:${id}`;
  }
  return `label:${c.label.trim().toLowerCase()}|${c.snippet.trim().slice(0, 60).toLowerCase()}`;
}

/** Number the citations in arrival order, one number per distinct source. */
export function numberCitations(citations: readonly CitationLike[]): PhilDraftMark[] {
  const seen = new Set<string>();
  const marks: PhilDraftMark[] = [];
  for (const c of citations) {
    const key = citationKey(c);
    if (seen.has(key)) continue;
    seen.add(key);
    marks.push({ n: marks.length + 1, label: c.label, snippet: c.snippet, raw: c.raw ?? null });
  }
  return marks;
}

/**
 * The library item ids a typed citation addresses directly. Providers key their
 * items by row (`program-<id>`, `past-answer-<id>`), so a citation that names
 * the row is an exact hit with no text comparison.
 */
function directLibraryIds(raw: unknown): string[] {
  const r = asRecord(raw);
  if (!r) return [];
  const kind = typeof r.kind === 'string' ? r.kind : '';
  if (kind === 'program' && typeof r.programId === 'string') return [`program-${r.programId}`];
  if (kind === 'chunk' && typeof r.chunkId === 'string') return [`past-answer-${r.chunkId}`];
  if (kind === 'team' && typeof r.memberId === 'string') return [`team-${r.memberId}`];
  return [];
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Match a mark to one library item, or null. Exact row ids first; then the
 * mark's label against the item's label; then the cited snippet against the
 * item's text. The text checks are deliberately conservative (a 40-character
 * run of the snippet inside the item, or the reverse), because a false match
 * lights the wrong row and the rail then lies about what Phil read.
 */
export function matchMarkToLibraryItem(
  mark: PhilDraftMark,
  items: readonly LibraryItem[],
): LibraryItem | null {
  const direct = directLibraryIds(mark.raw);
  for (const id of direct) {
    const hit = items.find((i) => i.id === id);
    if (hit) return hit;
  }
  const label = normalize(mark.label);
  if (label) {
    const byLabel = items.find((i) => normalize(i.label) === label);
    if (byLabel) return byLabel;
  }
  const snippet = normalize(mark.snippet);
  if (snippet.length >= 40) {
    const probe = snippet.slice(0, 40);
    const byText = items.find((i) => normalize(i.text).includes(probe));
    if (byText) return byText;
  }
  return null;
}

/**
 * Every mark resolved against the rail's items. `byItemId` lights the rows,
 * `unmatched` is rendered as its own group so no cited source goes unshown.
 */
export function matchMarksToLibrary(
  marks: readonly PhilDraftMark[],
  items: readonly LibraryItem[],
): { byItemId: Map<string, number>; unmatched: PhilDraftMark[] } {
  const byItemId = new Map<string, number>();
  const unmatched: PhilDraftMark[] = [];
  for (const mark of marks) {
    const hit = matchMarkToLibraryItem(mark, items);
    if (hit && !byItemId.has(hit.id)) byItemId.set(hit.id, mark.n);
    else if (!hit) unmatched.push(mark);
  }
  return { byItemId, unmatched };
}
