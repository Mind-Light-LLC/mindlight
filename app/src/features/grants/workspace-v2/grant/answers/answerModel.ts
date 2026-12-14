/**
 * Pure read helpers for the Answer Studio data shapes (no I/O, no React, no
 * `any`). These normalize the loosely-typed JSON columns on
 * `nonprofit_grant_applications` into safe view models the UI and the export
 * pipeline share:
 *
 *   - `question_answers`: Record<questionId, { content, word_count? } | string>
 *   - `cited_evidence`:   Record<questionId, Array<{ kind, ref_id, snippet, ... }>>
 *   - the NOFO question set (from `grant_opportunities.nofo_parsed_questions`,
 *     threaded in as `unknown` so the workspace stays defensive).
 *
 * Every helper tolerates null / malformed input and never throws. No em dashes.
 */

/** One answered question's normalized value. */
export interface AnswerValue {
  content: string;
  wordCount: number | null;
}

/** One normalized NOFO question. */
export interface NofoQuestionView {
  id: string;
  text: string;
  section: string | null;
  requirements: string | null;
  wordLimit: number | null;
  critical: boolean;
}

/** One normalized citation ref attached to an answer. */
export interface EvidenceRefView {
  kind: string;
  refId: string;
  snippet: string;
}

/** Read a single answer value from the loosely-typed `question_answers` entry. */
export function readAnswerValue(value: unknown): AnswerValue {
  if (typeof value === 'string') {
    return { content: value, wordCount: null };
  }
  if (value && typeof value === 'object') {
    const obj = value as { content?: unknown; word_count?: unknown };
    const content = typeof obj.content === 'string' ? obj.content : '';
    const wordCount =
      typeof obj.word_count === 'number' && Number.isFinite(obj.word_count) ? obj.word_count : null;
    return { content, wordCount };
  }
  return { content: '', wordCount: null };
}

/** Count whitespace-delimited words in a string (0 for empty). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}

/** True when an answer value carries non-whitespace content. */
export function isAnswered(value: AnswerValue): boolean {
  return value.content.trim().length > 0;
}

/** Normalize the whole `question_answers` map into an ordered id -> value map. */
export function readQuestionAnswers(questionAnswers: unknown): Map<string, AnswerValue> {
  const out = new Map<string, AnswerValue>();
  if (!questionAnswers || typeof questionAnswers !== 'object') return out;
  for (const [id, value] of Object.entries(questionAnswers as Record<string, unknown>)) {
    out.set(id, readAnswerValue(value));
  }
  return out;
}

/** Normalize the `cited_evidence` map into id -> refs (tolerant of shape drift). */
export function readCitedEvidence(citedEvidence: unknown): Map<string, EvidenceRefView[]> {
  const out = new Map<string, EvidenceRefView[]>();
  if (!citedEvidence || typeof citedEvidence !== 'object') return out;
  for (const [id, value] of Object.entries(citedEvidence as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue;
    const refs: EvidenceRefView[] = [];
    for (const entry of value) {
      if (!entry || typeof entry !== 'object') continue;
      const o = entry as { kind?: unknown; ref_id?: unknown; snippet?: unknown };
      refs.push({
        kind: typeof o.kind === 'string' ? o.kind : 'source',
        refId: typeof o.ref_id === 'string' ? o.ref_id : '',
        snippet: typeof o.snippet === 'string' ? o.snippet : '',
      });
    }
    if (refs.length > 0) out.set(id, refs);
  }
  return out;
}

/** Pull a string field from a loose record, trimmed; null when absent or blank. */
function strField(o: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const v = o[key];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
  }
  return null;
}

/**
 * Normalize `grant_opportunities.nofo_parsed_questions` into question views.
 * Tolerant: plain-string entries become a question with that text; objects map
 * `text`/`question`/`prompt`, `section`, `requirements`, `word_limit`, `critical`.
 * Each question gets a stable id (its own id when present, else `q_<index>`).
 */
export function readNofoQuestions(parsed: unknown): NofoQuestionView[] {
  if (!Array.isArray(parsed)) return [];
  const out: NofoQuestionView[] = [];
  parsed.forEach((entry, index) => {
    if (typeof entry === 'string') {
      const text = entry.trim();
      if (text.length === 0) return;
      out.push({
        id: `q_${index}`,
        text,
        section: null,
        requirements: null,
        wordLimit: null,
        critical: false,
      });
      return;
    }
    if (!entry || typeof entry !== 'object') return;
    const o = entry as Record<string, unknown>;
    const text = strField(o, 'text', 'question', 'prompt') ?? '';
    if (text.length === 0) return;
    const idRaw = o.id;
    const id =
      typeof idRaw === 'string' && idRaw.trim().length > 0
        ? idRaw.trim()
        : typeof idRaw === 'number'
          ? String(idRaw)
          : `q_${index}`;
    const wordLimitRaw = o.word_limit ?? o.wordLimit;
    const wordLimit =
      typeof wordLimitRaw === 'number' && Number.isFinite(wordLimitRaw) ? wordLimitRaw : null;
    out.push({
      id,
      text,
      section: strField(o, 'section', 'section_name', 'nofo_section'),
      requirements: strField(o, 'requirements', 'requirement'),
      wordLimit,
      critical: o.critical === true,
    });
  });
  return out;
}

/**
 * The title a question gets when only its answer KEY is known.
 *
 * Legacy applications keyed answers by the question's own text ("Statement of
 * need"), and that text is the right title. Seeded and imported ones key by a
 * slug ("q_need", "q-budget"), and a slug must never reach the screen: it reads
 * as a database column to the person writing the grant. A slug becomes its
 * plain words ("Need"); anything without slug punctuation is left as it is.
 */
export function titleFromAnswerKey(key: string): string {
  const trimmed = key.trim();
  if (!/[_-]/.test(trimmed) || /\s/.test(trimmed)) return trimmed;
  const words = trimmed
    .replace(/^q[_-]?\d*[_-]?/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (words.length === 0) return trimmed;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Build the ordered question list the Answer Studio renders. When the
 * opportunity carries parsed NOFO questions we use those (the authoritative
 * set); we also fold in any answered keys not represented there so saved work is
 * never hidden. When there are no parsed questions, we derive the list from the
 * answered keys alone.
 */
export function buildQuestionList(
  nofoQuestions: NofoQuestionView[],
  answers: Map<string, AnswerValue>,
): NofoQuestionView[] {
  const byId = new Map<string, NofoQuestionView>();
  for (const q of nofoQuestions) byId.set(q.id, q);
  const ordered: NofoQuestionView[] = [...nofoQuestions];
  for (const id of answers.keys()) {
    if (byId.has(id)) continue;
    ordered.push({
      id,
      text: titleFromAnswerKey(id),
      section: null,
      requirements: null,
      wordLimit: null,
      critical: false,
    });
  }
  return ordered;
}
