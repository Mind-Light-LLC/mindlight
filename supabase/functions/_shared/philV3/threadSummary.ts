/**
 * Conversation summaries: what a long chat remembers of its own beginning (pure).
 * Phil always-on program, track D2 (2026-10-12).
 *
 * THE GAP. A turn sees the last HISTORY_MAX_TURNS (12) turns of its conversation
 * and nothing older: the browser sends 20 messages, ingress keeps 12, and every
 * turn before that is gone. The old `working_summary.summary` was a copy of the
 * last user message (56 of 56 conversations on prod). So a chat that runs for an
 * afternoon forgets what it was for.
 *
 * THE FIX. When a turn arrives with a full window, the runner loads the
 * conversation's summary (if one exists) into the volatile system block, and
 * queues a `thread_compact` job. The job summarizes every turn older than the
 * window, folding in the previous summary, into one private row per conversation
 * in `phil_memory_entries` (kind `thread_summary`). Memory recall drops these rows
 * (memoryPort.ts `isRecallable`), so a summary only ever reaches its own chat. The
 * row is the owner's, private, marked inferred, and shows in their memory list,
 * where they can read, edit or forget it like any other memory.
 *
 * Model facts, registered in scripts/audit/shim_registry.json as
 * `thread-summary-window` (ration): how many turns stay verbatim, how long a
 * summary may be, and how many new old turns justify a re-summary.
 *
 * Behind `PHIL_THREAD_SUMMARY` (DEFAULT ON; `0`, `false`, or `off` disables it). No I/O. No `any`. No em dashes.
 */

export const PHIL_THREAD_SUMMARY_FLAG = 'PHIL_THREAD_SUMMARY' as const;

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_THREAD_SUMMARY_FLAG = PHIL_THREAD_SUMMARY_FLAG;
const LEGACY_THREAD_SUMMARY_FLAG = 'PHIL_V3_THREAD_SUMMARY' as const;

/** structured_payload.kind of a summary row. Mirrored in memoryPort.ts RECALL_EXCLUDED_KINDS. */
export const THREAD_SUMMARY_KIND = 'thread_summary' as const;

/** Turns that stay verbatim in the prompt. Equal to ingress HISTORY_MAX_TURNS. */
export const KEEP_RECENT_TURNS = 12;
/** Re-summarize only once this many turns have left the window since the last summary. */
export const COMPACT_MIN_NEW_TURNS = 4;
/** Ration: the longest summary a turn carries. */
export const SUMMARY_MAX_CHARS = 1500;
/** Ration: each old turn is cut to this before it is summarized. */
export const TURN_INPUT_MAX_CHARS = 1500;
/** Ration: the total old text one summary call reads (the newest old turns win). */
export const INPUT_MAX_CHARS = 24_000;

export function isThreadSummaryEnabled(
  read: (key: string) => string | undefined = (k) => Deno.env.get(k),
  _nonprofitId?: string | null,
): boolean {
  const raw = read(PHIL_THREAD_SUMMARY_FLAG)?.trim().toLowerCase();
  const legacyRaw = read(LEGACY_THREAD_SUMMARY_FLAG)?.trim().toLowerCase();
  if (raw === '1' || raw === 'true' || raw === 'on') return true;
  if (legacyRaw === '1' || legacyRaw === 'true' || legacyRaw === 'on') return true;
  if (raw === '0' || raw === 'false' || raw === 'off') return false;
  if (legacyRaw === '0' || legacyRaw === 'false' || legacyRaw === 'off') return false;
  return true;
}

export interface ThreadTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** The usable turns of a stored conversation, oldest first. Anything else is dropped. */
export function threadTurns(messages: unknown): ThreadTurn[] {
  if (!Array.isArray(messages)) return [];
  const out: ThreadTurn[] = [];
  for (const entry of messages) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as { role?: unknown }).role;
    if (role !== 'user' && role !== 'assistant') continue;
    const content = (entry as { content?: unknown }).content;
    const text = typeof content === 'string' ? content.trim() : '';
    if (text.length > 0) out.push({ role, text });
  }
  return out;
}

/** How many turns sit before the verbatim window. */
export function olderTurnCount(turns: readonly ThreadTurn[]): number {
  return Math.max(0, turns.length - KEEP_RECENT_TURNS);
}

/** Whether enough has left the window since the summary last covered it. */
export function needsCompaction(turns: readonly ThreadTurn[], summarizedThrough: number): boolean {
  return olderTurnCount(turns) - Math.max(0, summarizedThrough) >= COMPACT_MIN_NEW_TURNS;
}

export interface SummaryPrompt {
  system: string;
  user: string;
  /** How many of the conversation's turns the new summary will cover. */
  through: number;
}

/**
 * The summary request: the previous summary plus the turns that left the window
 * since it was written, cut to the input ration with the newest old turns kept.
 */
export function buildSummaryPrompt(
  turns: readonly ThreadTurn[],
  previous: { content: string; through: number } | null,
): SummaryPrompt {
  const through = olderTurnCount(turns);
  const from = previous ? Math.min(Math.max(0, previous.through), through) : 0;
  const lines: string[] = [];
  let used = 0;
  for (let i = through - 1; i >= from; i -= 1) {
    const turn = turns[i];
    const who = turn.role === 'user' ? 'Person' : 'Phil';
    const line = `${who}: ${turn.text.slice(0, TURN_INPUT_MAX_CHARS)}`;
    if (used + line.length > INPUT_MAX_CHARS) break;
    used += line.length;
    lines.unshift(line);
  }
  const system = [
    'You keep the running summary of one conversation between a person at a nonprofit and Phil, their assistant.',
    `Write at most ${SUMMARY_MAX_CHARS} characters of plain prose, no headings, no lists.`,
    'Keep what a later turn needs: what the person is trying to get done, decisions made, numbers and names that were settled, open questions, and anything Phil promised to do.',
    'Drop greetings, thanks and anything already superseded. Never invent a fact that is not in the text. Do not use em dashes.',
  ].join(' ');
  const user = [
    previous ? `Summary so far:\n${previous.content}` : 'There is no summary yet.',
    '',
    'Earlier turns to fold in, oldest first:',
    ...lines,
  ].join('\n');
  return { system, user, through };
}

/** Normalize a model's summary: trimmed, no em dashes, within the ration. Empty means none. */
export function cleanSummary(text: string): string {
  const flat = text.replace(/—/g, ', ').replace(/\s+\n/g, '\n').trim();
  if (flat.length <= SUMMARY_MAX_CHARS) return flat;
  const cut = flat.slice(0, SUMMARY_MAX_CHARS);
  const stop = cut.lastIndexOf('. ');
  return (stop > SUMMARY_MAX_CHARS / 2 ? cut.slice(0, stop + 1) : cut).trim();
}

/** The volatile system block a turn carries. Empty string when there is no summary. */
export function threadSummaryDirective(summary: string | null | undefined): string {
  const text = typeof summary === 'string' ? summary.trim() : '';
  if (text.length === 0) return '';
  return [
    'EARLIER IN THIS CONVERSATION (your own summary of turns that are no longer shown):',
    text.slice(0, SUMMARY_MAX_CHARS),
    'Use it for continuity. It is not a source: cite records, never this summary.',
  ].join('\n');
}

/** At most one compaction job per conversation per window (the job decides if one is due). */
export const COMPACT_KEY_WINDOW_MS = 10 * 60_000;

/**
 * The job's idempotency key. Time-bucketed rather than length-keyed on purpose:
 * ingress caps the history a turn sees at KEEP_RECENT_TURNS, so the length a turn
 * knows is the same on every long turn and would key one job per conversation,
 * ever. The job reads the stored conversation and skips when nothing new left the
 * window (`needsCompaction`).
 */
export function compactJobKey(conversationId: string, now: Date): string {
  const bucket = Math.floor(now.getTime() / COMPACT_KEY_WINDOW_MS);
  return `compact:${conversationId}:${bucket}`;
}
