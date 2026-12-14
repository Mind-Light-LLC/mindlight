/**
 * Turn an uploaded past grant application into reusable Answer Library rows
 * (Edge / Deno runtime).
 *
 * The gap this closes. `PastGrantUpload` stores a submitted application and says
 * so honestly: the file is filed, and nothing reached the library, because
 * `uploadWorkspaceFile` stores a document without reading it. This module is the
 * reading half. A model is handed the file and asked to split it into the
 * questions the funder asked and the answers the org gave; everything here is the
 * pure, defensive half that decides what survives and what a surviving pair looks
 * like as a database row.
 *
 * THE ONE CONSTRAINT THAT DECIDES THE SHAPE. `usePastAnswersProvider` returns
 * only rows whose `source_type` is `grant_answer`, and
 * `nonprofit_knowledge_base` carries a unique index on
 * `(source_ref, source_type) WHERE source_ref IS NOT NULL`. Both verified against
 * prod. So an extracted answer must be written with that exact source_type or it
 * will sit in the table and never appear in the library, and each answer from one
 * file needs its OWN stable source_ref or the second one overwrites the first.
 *
 * Idempotency is the reason `sourceRefFor` is a hash rather than a random uuid.
 * Re-extracting the same file produces the same refs, so the upsert updates the
 * same rows instead of duplicating the org's library every time somebody retries.
 *
 * Pure module: no Deno APIs beyond WebCrypto, no DB, no fetch. No `any`.
 * No em dashes.
 */

/** The library reader's filter. Anything else is invisible to it. */
export const GRANT_ANSWER_TYPE = 'grant_answer';

/** Bounds so one bad reply cannot write a thousand rows. */
export const MAX_ANSWERS_PER_FILE = 40;
const QUESTION_MAX = 400;
const ANSWER_MAX = 12_000;
const LABEL_MAX = 160;
const SECTION_MAX = 120;

/** Below this an "answer" is a heading or a stray line, not reusable prose. */
export const MIN_ANSWER_CHARS = 120;

/** One question and the answer the org actually gave it. */
export interface PastGrantAnswer {
  question: string;
  answer: string;
  /** The funder's own section name when the document stated one. */
  section: string | null;
}

/** What the org told us about the file, used for provenance and labels. */
export interface PastGrantContext {
  nonprofitId: string;
  /** `workspace_files.id` for the uploaded document. */
  fileId: string;
  fileName: string;
  /** Funder as the uploader named it, when they named one. */
  funderName?: string | null;
  /** Outcome as the uploader stated it. NEVER inferred from the text. */
  outcome?: 'awarded' | 'declined' | 'unknown';
}

/** A row ready for `nonprofit_knowledge_base`. */
export interface PastGrantKbRow {
  nonprofit_id: string;
  type: string;
  source_type: string;
  source_ref: string;
  label: string;
  content: string;
  metadata: Record<string, unknown>;
  is_verified: boolean;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function bound(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max).trimEnd();
}

function firstString(source: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = text(source[key]);
    if (value) return value;
  }
  return '';
}

/**
 * Defensive parse of the model's reply.
 *
 * Accepts `{ "answers": [...] }`, `{ "pairs": [...] }`, or a bare array, and
 * tolerates the key spellings a model drifts between. A pair survives only with a
 * question AND an answer of real length: a heading with no prose under it is not a
 * reusable answer, and letting those through would fill the library with fragments
 * that make every future search worse.
 *
 * Never throws. An unparseable reply yields an empty list, which the caller treats
 * as "nothing was extracted" rather than as a failure of the upload.
 */
export function parsePastGrantAnswers(raw: string): PastGrantAnswer[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  const container =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  const list: unknown = Array.isArray(parsed)
    ? parsed
    : container
      ? (container.answers ?? container.pairs ?? container.sections ?? container.results)
      : null;
  if (!Array.isArray(list)) return [];

  const out: PastGrantAnswer[] = [];
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const question = firstString(obj, ['question', 'prompt', 'q', 'questionText']);
    const answer = firstString(obj, ['answer', 'response', 'a', 'answerText', 'content']);
    if (!question || answer.length < MIN_ANSWER_CHARS) continue;

    out.push({
      question: bound(question, QUESTION_MAX),
      answer: bound(answer, ANSWER_MAX),
      section:
        bound(firstString(obj, ['section', 'sectionName', 'heading', 'category']), SECTION_MAX) ||
        null,
    });
    if (out.length >= MAX_ANSWERS_PER_FILE) break;
  }
  return out;
}

/**
 * A stable uuid for one answer within one file.
 *
 * Derived from the file id and the answer's position, so re-extraction upserts the
 * same rows rather than duplicating them. Formatted as a v4-shaped uuid because
 * `source_ref` is a uuid column; the bits are a SHA-256 digest, not randomness,
 * which is exactly the property that makes the write idempotent.
 */
export async function sourceRefFor(fileId: string, index: number): Promise<string> {
  const data = new TextEncoder().encode(`${GRANT_ANSWER_TYPE}:${fileId}:${index}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const bytes = digest.slice(0, 16);
  // Stamp the version and variant nibbles so the value is a well-formed uuid.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The human label a reader sees in the library list. */
export function labelFor(answer: PastGrantAnswer, context: PastGrantContext): string {
  const funder = text(context.funderName ?? '');
  const head = answer.section || answer.question;
  return bound(funder ? `${funder}: ${head}` : head, LABEL_MAX);
}

/**
 * Build the rows for one file's extracted answers.
 *
 * `is_verified` is always false. A captured answer is a private operational store
 * for the org's own writing and must never touch the Verification Score or any
 * trust or ranking signal, which is the same rule `grant-kb-capture` follows.
 *
 * `outcome` is recorded only when the UPLOADER stated it. The model is never asked
 * to guess whether a grant was won: a wrong "awarded" would make a losing answer
 * look like a winning template, which is worse than not knowing.
 */
export async function buildPastGrantKbRows(
  answers: readonly PastGrantAnswer[],
  context: PastGrantContext,
): Promise<PastGrantKbRow[]> {
  const rows: PastGrantKbRow[] = [];
  for (let index = 0; index < answers.length; index += 1) {
    const answer = answers[index];
    rows.push({
      nonprofit_id: context.nonprofitId,
      type: GRANT_ANSWER_TYPE,
      source_type: GRANT_ANSWER_TYPE,
      source_ref: await sourceRefFor(context.fileId, index),
      label: labelFor(answer, context),
      content: answer.answer,
      metadata: {
        captured_from: 'past_grant_upload',
        question: answer.question,
        section: answer.section,
        file_id: context.fileId,
        file_name: context.fileName,
        funder_name: text(context.funderName ?? '') || null,
        // Absent unless the uploader said so. Never inferred from the document.
        outcome: context.outcome && context.outcome !== 'unknown' ? context.outcome : null,
        answer_index: index,
      },
      is_verified: false,
    });
  }
  return rows;
}

/** The strict-JSON instruction for the extracting model. */
export const PAST_GRANT_SYSTEM_INSTRUCTION =
  'You are reading a grant application a nonprofit ALREADY SUBMITTED. Split it into the ' +
  'questions the funder asked and the answers this organization gave, as JSON only, in this ' +
  'exact shape: {"answers":[{"question":string,"answer":string,"section":string}]}. Rules: ' +
  'copy the answer text VERBATIM from the document, never summarize or improve it, because ' +
  'this is being saved as the organization own words for reuse; include a pair only when the ' +
  'document actually contains both the question and a substantive answer; use the funder own ' +
  'section heading for "section" when there is one and omit the field otherwise; do NOT invent ' +
  'questions that are not in the document; do NOT state whether the grant was won. No prose ' +
  'outside the JSON.';
