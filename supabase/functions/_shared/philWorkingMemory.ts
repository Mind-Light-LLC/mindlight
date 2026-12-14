/**
 * WORKING memory: the conversation's active task set, as a real row.
 *
 * WHAT WAS HERE BEFORE, and why this exists. `phil_memory_entries` has always
 * accepted `memory_type='working'` and the live table carries ZERO such rows.
 * Working memory was SYNTHESIZED at read time in `philEnterprise.ts` from
 * `phil_conversations.working_summary`, a client-written object of exactly three
 * keys: `lastUserMessage`, `lastAssistantMessage`, and `summary`. Introspected
 * on prod 2026-08-18: `summary` is a byte-for-byte copy of `lastUserMessage` in
 * 56 of 56 populated conversations, zero distinct. Nothing distilled anything.
 * The layer named "working memory" was an echo of the last turn.
 *
 * Two consequences, and both are why a row rather than a better echo:
 *   - A synthesized entry cannot DECAY (no `expires_at`), cannot be ATTRIBUTED
 *     (no `profile_id`), cannot be CONSOLIDATED into episodic, and cannot carry
 *     visibility. It is invisible to every mechanism the other layers have.
 *   - Being client-written, its content is whatever the browser last sent.
 *
 * THE MODEL: an incremental ACCUMULATOR, not a re-derivation. Each turn reads
 * the existing row and merges the new turn into it. That is both cheaper (one
 * indexed read by fingerprint, versus re-reading the whole transcript every
 * turn) and the more faithful shape: working memory updates as things happen, it
 * does not recompute itself from the beginning of the conversation.
 *
 * DETERMINISTIC ON PURPOSE. This runs on EVERY turn, so an LLM call here would
 * multiply the cost of every single message. The distiller is pure string work:
 * it extracts the current ask, tracks questions the user asked that were not
 * answered, and counts turns. Semantic distillation is the consolidator's job
 * and it already uses a model; working memory is supposed to be the fast,
 * cheap, fast-decaying layer, which is exactly what deterministic extraction is
 * good at.
 *
 * DECAY. `expires_at` is refreshed on every turn, so the row lives while the
 * conversation is live and lapses on its own once the conversation stops. That
 * is the point of the layer: working memory that never expires is just bad
 * episodic memory.
 *
 * Pure functions plus one fail-soft writer. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { appendRecentOpening, type CadenceMemoryState } from './phil/cadenceMemory.ts';

/** How long a working row outlives its last turn. */
export const WORKING_MEMORY_TTL_MINUTES = 90;

/** Hard caps, so an accumulator can never grow without bound. */
export const MAX_OPEN_QUESTIONS = 5;
export const MAX_FOCUS_CHARS = 400;
export const MAX_QUESTION_CHARS = 200;

/** The structured shape stored in `structured_payload`. */
export interface WorkingMemoryPayload {
  /** The current ask, normalized. What this conversation is about RIGHT NOW. */
  focus: string;
  /** User questions with no answering assistant turn yet, oldest first. */
  openQuestions: string[];
  /** Turns merged into this row since it was created. */
  turnCount: number;
  /** ISO timestamp of the first turn that built this row. */
  startedAt: string;
  /** ISO timestamp of the most recent merge. */
  lastTurnAt: string;
  /** Optional cross-thread cadence anti-repetition and proactive nudge cooldown state. */
  cadence?: CadenceMemoryState;
}

/** One turn handed to the accumulator. */
export interface WorkingMemoryTurn {
  userMessage: string;
  assistantMessage: string;
  /** Injected so the function stays pure and testable. */
  now: Date;
}

/** Collapse whitespace and clamp, without cutting mid-word where avoidable. */
function normalizeText(raw: string, max: number): string {
  const flat = raw.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

/**
 * Split a user message into the questions it asks. A turn can carry several,
 * and only the ones an assistant turn does not address should survive.
 */
export function extractQuestions(userMessage: string): string[] {
  const flat = userMessage.replace(/\s+/g, ' ').trim();
  if (!flat) return [];
  return flat
    .split(/(?<=\?)\s+/)
    .map((part) => part.trim())
    .filter((part) => part.endsWith('?') && part.length > 8)
    .map((part) => normalizeText(part, MAX_QUESTION_CHARS));
}

/**
 * Content words of a question, for the answered-check below. Stopwords are
 * dropped so "what is our runway?" matches an answer about runway rather than
 * about the word "what".
 */
const STOPWORDS = new Set([
  'what',
  'when',
  'where',
  'which',
  'who',
  'whom',
  'whose',
  'why',
  'how',
  'is',
  'are',
  'was',
  'were',
  'the',
  'a',
  'an',
  'of',
  'to',
  'in',
  'on',
  'for',
  'and',
  'or',
  'do',
  'does',
  'did',
  'can',
  'could',
  'should',
  'would',
  'we',
  'our',
  'us',
  'i',
  'my',
  'me',
  'you',
  'your',
  'it',
  'its',
  'that',
  'this',
  'there',
  'have',
  'has',
  'had',
  'be',
  'been',
  'with',
  'from',
  'at',
  'by',
  'about',
  'any',
  'all',
  'not',
  'no',
  'yes',
  'if',
  'then',
  'so',
]);

function contentWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word));
}

/**
 * Conservative answered-check: an assistant turn answers a question when it
 * covers most of the question's content words. Deliberately biased toward
 * leaving a question OPEN, because a question wrongly dropped is invisible while
 * one wrongly kept is merely noise the next turn clears.
 */
export function looksAnswered(question: string, assistantMessage: string): boolean {
  const words = contentWords(question);
  if (words.length === 0) return true;
  const answer = new Set(contentWords(assistantMessage));
  if (answer.size === 0) return false;
  const covered = words.filter((word) => answer.has(word)).length;
  return covered / words.length >= 0.6;
}

/** An empty accumulator, for the first turn of a conversation. */
export function emptyWorkingMemory(now: Date): WorkingMemoryPayload {
  const iso = now.toISOString();
  return { focus: '', openQuestions: [], turnCount: 0, startedAt: iso, lastTurnAt: iso };
}

/**
 * Merge one turn into the accumulator. PURE: same inputs, same output, no I/O
 * and no clock read (the caller injects `now`).
 *
 * Order matters. Questions carried in from earlier turns are resolved against
 * THIS assistant message first, then this turn's own new questions are appended
 * (also checked against this same answer, since Phil usually answers in the
 * turn it is asked). Oldest-first, capped, so the list is a stack of what is
 * still outstanding rather than an ever-growing log.
 */
export function mergeTurn(
  previous: WorkingMemoryPayload | null,
  turn: WorkingMemoryTurn,
): WorkingMemoryPayload {
  const base = previous ?? emptyWorkingMemory(turn.now);
  const user = turn.userMessage.trim();
  const assistant = turn.assistantMessage.trim();

  const carried = base.openQuestions.filter((question) => !looksAnswered(question, assistant));
  const asked = extractQuestions(user).filter((question) => !looksAnswered(question, assistant));

  const merged: string[] = [...carried];
  for (const question of asked) {
    if (!merged.some((existing) => existing.toLowerCase() === question.toLowerCase())) {
      merged.push(question);
    }
  }

  const nextCadence = base.cadence ? appendRecentOpening(base.cadence, assistant) : undefined;

  return {
    focus: user ? normalizeText(user, MAX_FOCUS_CHARS) : base.focus,
    openQuestions: merged.slice(-MAX_OPEN_QUESTIONS),
    turnCount: base.turnCount + 1,
    startedAt: base.startedAt,
    lastTurnAt: turn.now.toISOString(),
    ...(nextCadence ? { cadence: nextCadence } : {}),
  };
}

/**
 * The one-line `content` a recall bundle renders. Distinct from `focus`: it
 * states what is OUTSTANDING as well as what is active, which is the part the
 * old echo could never say.
 */
export function renderWorkingContent(payload: WorkingMemoryPayload): string {
  const focus = payload.focus || 'Active conversation.';
  if (payload.openQuestions.length === 0) return focus;
  const count = payload.openQuestions.length;
  const noun = count === 1 ? 'open question' : 'open questions';
  return `${focus} (${count} ${noun}: ${payload.openQuestions.join(' | ')})`;
}

/**
 * IDENTITY IS THE CONVERSATION, NOT THE FINGERPRINT.
 *
 * `phil_memory_entries.fingerprint` is a GENERATED column
 * (`lower(btrim(regexp_replace(content, '\s+', ' ', 'g')))`), so it cannot be
 * written and it tracks CONTENT, which changes every turn. The first draft of
 * this module tried to upsert on it and prod rejected the insert outright with
 * "cannot insert a non-DEFAULT value into column fingerprint". Because
 * `writeWorkingMemory` is fail-soft, that would have been swallowed on every
 * turn and working memory would have stayed at zero rows permanently, with no
 * error anywhere. The natural key is (nonprofit_id, conversation_id, 'working').
 *
 * THE COLLISION THIS HANDLES. A live UNIQUE index,
 * `idx_phil_memory_entries_fingerprint_live`, covers
 * (nonprofit_id, coalesce(assistant_key,''), memory_type, fingerprint) for rows
 * with status in (candidate, active, approved). Since fingerprint is the
 * content, two DIFFERENT conversations in one org whose working content happens
 * to render identically ("thanks", an identical opening question) collide. That
 * is uncommon but not rare enough to ignore, and fail-soft would have hidden it
 * as one conversation's working memory silently ceasing to update. On a
 * conflict the write retries once with a short conversation discriminator
 * appended, which is ugly exactly as often as the collision occurs and never
 * otherwise.
 */
function isUniqueViolation(error: { code?: string | null } | null): boolean {
  return !!error && error.code === '23505';
}

export interface WriteWorkingMemoryArgs {
  supabase: SupabaseClient;
  nonprofitId: string;
  conversationId: string;
  assistantKey: string;
  profileId: string | null;
  turn: WorkingMemoryTurn;
}

/**
 * Read this conversation's working row, merge the turn, write it back.
 * FAIL-SOFT end to end: any error returns null and leaves the turn as it was,
 * because losing a working-memory update must never cost the user their message.
 */
const WORKING_MEMORY_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function writeWorkingMemory(
  args: WriteWorkingMemoryArgs,
): Promise<WorkingMemoryPayload | null> {
  const { supabase, nonprofitId, conversationId, assistantKey, profileId, turn } = args;
  if (
    !conversationId ||
    !WORKING_MEMORY_UUID_RE.test(conversationId) ||
    (!turn.userMessage.trim() && !turn.assistantMessage.trim())
  ) {
    return null;
  }

  try {
    const existing = await supabase
      .from('phil_memory_entries')
      .select('id, structured_payload')
      .eq('nonprofit_id', nonprofitId)
      .eq('conversation_id', conversationId)
      .eq('memory_type', 'working')
      .maybeSingle();

    const raw = existing.data?.structured_payload;
    const previous =
      raw &&
      typeof raw === 'object' &&
      typeof (raw as WorkingMemoryPayload).focus === 'string' &&
      Array.isArray((raw as WorkingMemoryPayload).openQuestions)
        ? (raw as WorkingMemoryPayload)
        : null;

    const payload = mergeTurn(previous, turn);
    const expiresAt = new Date(
      turn.now.getTime() + WORKING_MEMORY_TTL_MINUTES * 60_000,
    ).toISOString();

    const buildRow = (content: string) => ({
      nonprofit_id: nonprofitId,
      conversation_id: conversationId,
      assistant_key: assistantKey,
      memory_type: 'working',
      // 'user', not 'conversation'. `phil_memory_entries_scope_check` admits only
      // (assistant | nonprofit | user | task) and prod rejected 'conversation'
      // outright. Working memory is one person's private active context, which is
      // what 'user' means here, and it pairs with visibility 'private' below.
      scope: 'user',
      status: 'active',
      content,
      structured_payload: payload as unknown as Record<string, unknown>,
      confidence: 0.72,
      pinned: false,
      visibility: 'private',
      profile_id: profileId,
      importance: 2,
      expires_at: expiresAt,
      updated_at: turn.now.toISOString(),
    });

    const primary = renderWorkingContent(payload);
    const disambiguated = `${primary} [${conversationId.slice(0, 8)}]`;

    const write = async (content: string) => {
      if (existing.data?.id) {
        const res = await supabase
          .from('phil_memory_entries')
          .update(buildRow(content))
          .eq('id', existing.data.id);
        return res.error ?? null;
      }
      const res = await supabase.from('phil_memory_entries').insert(buildRow(content));
      return res.error ?? null;
    };

    let error = await write(primary);
    if (isUniqueViolation(error)) error = await write(disambiguated);
    return error ? null : payload;
  } catch {
    return null;
  }
}
