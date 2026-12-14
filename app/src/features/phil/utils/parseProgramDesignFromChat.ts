/**
 * parseProgramDesignFromChat: conservative, pure extraction of a create-able
 * DRAFT program from Phil's prose program design in dashboard chat.
 *
 * Returns `null` unless BOTH hold:
 *   1. a confident program name is found (labeled "Proposed Program:" line,
 *      a non-generic heading, or a standalone bold title line), and
 *   2. the turn looks like a program design (the preceding user prompt invoked
 *      `/program_creation`, or the text carries >= 2 labeled design fields
 *      such as "Category:", "Location:", "Frequency:").
 *
 * The returned `payload` is ready for `assistantActions.execute('program-create', …)`:
 * it carries a `programSpec` (validated here with the same `parseProgramSpecV1`
 * the handler re-runs) plus a deterministic `idempotencyKey` derived from the
 * message id (or a content hash), so double-clicks / re-renders cannot create
 * duplicate rows. Parsing executes nothing; this is extraction only.
 *
 * No `any`.
 */

import { parseProgramSpecV1, PROGRAM_SPEC_VERSION } from '@lib/programSpecV1';
import type { AssistantActionPayload } from '@api';

export type ProgramDesignChatInput = {
  /** The assistant message text (chat prose / markdown). */
  messageText: string;
  /** The nearest preceding user prompt in the thread, when available. */
  userPromptText?: string | null;
  /** Stable id of the assistant message; seeds the idempotency key. */
  messageId?: string | null;
};

export type ProgramDesignDraft = {
  name: string;
  category: string | null;
  location: string | null;
  frequency: string | null;
  description: string | null;
  status: 'draft';
  idempotencyKey: string;
  /** Ready for `assistantActions.execute('program-create', payload, nonprofitId, …)`. */
  payload: AssistantActionPayload;
};

const IDEMPOTENCY_PREFIX = 'phil-chat-program-design';
const MAX_NAME_LEN = 120;
const MAX_FIELD_LEN = 160;
const MAX_DESCRIPTION_LEN = 1500;

/** Section/heading titles that are chrome, never a program name. */
const GENERIC_HEADING_RE =
  /^(proposed program|program (design|overview|proposal|summary|plan|details?|structure|name|title)|overview|summary|description|what it is|who it serves|how it works|why it matters|goals?|objectives?|outcomes?|impact|budget|costs?|staffing|team|timeline|schedule|next steps?|recommendations?|category|location|frequency|cadence|logistics|design|structure|activities|curriculum|partners?|partnerships?|funding|evaluation|measurement|risks?|mission alignment|key components?|success metrics)$/i;

const NAME_LABEL_RE =
  /^(?:[-*•◦]\s*)?(?:proposed program(?: name)?|program name|program title)\s*:\s*(.+)$/i;

const SECTION_DESC_TITLE_RE =
  /^(what it is|overview|description|summary|program description|about(?: the)? program)$/i;

const SKILL_TOKEN_RE = /(^|\s)[\\/]program_creation\b/i;

/** Remove inline markdown emphasis/code markers so label lines match plainly. */
function stripInlineMarkdown(line: string): string {
  return line.replace(/\*\*|__|`/g, '').replace(/\*/g, '');
}

/** Final cleanup for an extracted value: markdown, quotes, trailing colon/dashes. */
function cleanValue(raw: string): string {
  return stripInlineMarkdown(raw)
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/[:\s—-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHeadingLine(rawLine: string): boolean {
  return /^\s*#{1,6}\s+\S/.test(rawLine);
}

/** A standalone fully-bold line like `**Bright Futures**` (optionally with colon). */
function isBoldTitleLine(rawLine: string): boolean {
  return /^\s*\*\*[^*]+\*\*:?\s*$/.test(rawLine);
}

function headingText(rawLine: string): string {
  return cleanValue(rawLine.replace(/^\s*#{1,6}\s+/, '').replace(/\s*#+\s*$/, ''));
}

function isPlausibleName(candidate: string): boolean {
  return candidate.length >= 3 && candidate.length <= MAX_NAME_LEN && !candidate.endsWith('?');
}

/** First `Label: value` match across lines (bullets and bold tolerated). */
function labeledValue(strippedLines: string[], labelPattern: string): string | null {
  const re = new RegExp(`^(?:[-*•◦]\\s*)?(?:${labelPattern})\\s*:\\s*(.+)$`, 'i');
  for (const line of strippedLines) {
    const match = line.match(re);
    if (match) {
      const value = cleanValue(match[1]);
      if (value && value.length <= MAX_FIELD_LEN) return value;
    }
  }
  return null;
}

function extractName(rawLines: string[], strippedLines: string[]): string | null {
  // 1. Explicit label, either standalone or inside a heading ("## Proposed Program: X").
  for (const line of strippedLines) {
    const match = line.replace(/^\s*#{1,6}\s*/, '').match(NAME_LABEL_RE);
    if (match) {
      const value = cleanValue(match[1]);
      if (isPlausibleName(value)) return value;
    }
  }
  // 2. First non-generic markdown heading.
  for (const raw of rawLines) {
    if (!isHeadingLine(raw)) continue;
    let text = headingText(raw);
    const inner = text.match(NAME_LABEL_RE);
    if (inner) text = cleanValue(inner[1]);
    if (!text || GENERIC_HEADING_RE.test(text)) continue;
    if (isPlausibleName(text)) return text;
    break; // A first heading that is a sentence/question means low confidence.
  }
  // 3. A standalone bold title among the first non-empty lines.
  let seen = 0;
  for (const raw of rawLines) {
    if (!raw.trim()) continue;
    seen += 1;
    if (seen > 10) break;
    if (!isBoldTitleLine(raw)) continue;
    const text = cleanValue(raw);
    if (!text || GENERIC_HEADING_RE.test(text) || /:/.test(text)) continue;
    if (isPlausibleName(text)) return text;
  }
  return null;
}

/** True for lines that are structure (headings, bullets, labels), not body prose. */
function isStructuralLine(rawLine: string, strippedLine: string): boolean {
  if (!rawLine.trim()) return true;
  if (isHeadingLine(rawLine) || isBoldTitleLine(rawLine)) return true;
  if (/^\s*(?:[-*•◦]|\d+\.)\s+/.test(rawLine)) return true;
  if (/^\s*\|/.test(rawLine)) return true;
  return /^(?:[-*•◦]\s*)?[A-Za-z][A-Za-z /&]{1,40}:\s+\S/.test(strippedLine);
}

function paragraphAfterIndex(rawLines: string[], strippedLines: string[], start: number): string {
  const collected: string[] = [];
  for (let i = start; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (!raw.trim()) {
      if (collected.length > 0) break;
      continue;
    }
    if (isStructuralLine(raw, strippedLines[i])) break;
    collected.push(stripInlineMarkdown(raw).trim());
  }
  return collected.join(' ').trim();
}

function extractDescription(rawLines: string[], strippedLines: string[]): string | null {
  // Prefer the paragraph under a "What It Is"-style section title (heading or bold).
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (!isHeadingLine(raw) && !isBoldTitleLine(raw)) continue;
    const title = isHeadingLine(raw) ? headingText(raw) : cleanValue(raw);
    if (!SECTION_DESC_TITLE_RE.test(title)) continue;
    const paragraph = paragraphAfterIndex(rawLines, strippedLines, i + 1);
    if (paragraph.length >= 20) return paragraph.slice(0, MAX_DESCRIPTION_LEN);
  }
  // Fall back to the first substantial prose paragraph.
  for (let i = 0; i < rawLines.length; i++) {
    if (isStructuralLine(rawLines[i], strippedLines[i])) continue;
    const paragraph = paragraphAfterIndex(rawLines, strippedLines, i);
    if (paragraph.length >= 40) return paragraph.slice(0, MAX_DESCRIPTION_LEN);
    if (paragraph.length > 0) i += 1; // skip short fragment and keep scanning
  }
  return null;
}

/** Deterministic FNV-1a 32-bit hex hash (idempotency fallback when no message id). */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function programDesignIdempotencyKey(
  messageText: string,
  messageId?: string | null,
): string {
  const id = typeof messageId === 'string' ? messageId.trim() : '';
  return id
    ? `${IDEMPOTENCY_PREFIX}:id:${id}`
    : `${IDEMPOTENCY_PREFIX}:h:${fnv1aHex(messageText.trim())}`;
}

export function parseProgramDesignFromChat(
  input: ProgramDesignChatInput,
): ProgramDesignDraft | null {
  const text = typeof input.messageText === 'string' ? input.messageText : '';
  if (!text.trim()) return null;

  const rawLines = text.split('\n');
  const strippedLines = rawLines.map((line) => stripInlineMarkdown(line).trim());

  const category = labeledValue(strippedLines, 'category');
  const location = labeledValue(strippedLines, 'location');
  const frequency = labeledValue(strippedLines, 'frequency|cadence');
  const labeledFieldCount = [category, location, frequency].filter(Boolean).length;

  const hasSkillSignal = SKILL_TOKEN_RE.test(input.userPromptText ?? '');
  if (!hasSkillSignal && labeledFieldCount < 2) return null;

  const name = extractName(rawLines, strippedLines);
  if (!name) return null;

  const description = extractDescription(rawLines, strippedLines);
  const idempotencyKey = programDesignIdempotencyKey(text, input.messageId);

  // Same shape `resolveProgramUpsertPayload` re-validates with `parseProgramSpecV1`;
  // description travels ONLY in the spec so the handler never doubles it.
  const programSpec: Record<string, unknown> = {
    programSpecVersion: PROGRAM_SPEC_VERSION,
    name,
    description,
    status: 'draft',
    category,
    location,
    frequency,
  };
  const checked = parseProgramSpecV1(programSpec);
  if (!checked.ok || !checked.spec) return null;

  const payload: AssistantActionPayload = {
    name,
    status: 'draft',
    idempotencyKey,
    programSpec,
  };

  return {
    name,
    category,
    location,
    frequency,
    description,
    status: 'draft',
    idempotencyKey,
    payload,
  };
}
