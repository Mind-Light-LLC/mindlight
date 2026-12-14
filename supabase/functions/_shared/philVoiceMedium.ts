/**
 * Phil's `voice` medium: how a turn is shaped when the person is listening,
 * not reading.
 *
 * Voice is a transport, never a second Phil. The turn is the same canonical
 * `phil` chat turn on the same conversation: citations, approval cards and
 * memory capture are unchanged, and the full response still renders in the
 * thread. This module only adds (a) the spoken-style directive the prompt
 * compiler appends for `medium: 'voice'`, and (b) `toSpeakableText`, which
 * turns the rendered answer into the text handed to speech synthesis.
 *
 * Model dependence: this encodes a fact about the MEDIUM (audio cannot carry
 * tables, links, markers or ids, and voice can never approve anything), not a
 * model defect, so it is not a shim and is not in `shim_registry.json`.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

export const PHIL_MEDIA = ['text', 'voice'] as const;
export type PhilMedium = (typeof PHIL_MEDIA)[number];

export const PHIL_VOICE_DELIVERY_HINTS = ['urgent', 'hesitant', 'steady'] as const;
export type PhilVoiceDeliveryHint = (typeof PHIL_VOICE_DELIVERY_HINTS)[number];

/** Allowlist read of a request's `medium`; anything unknown is plain text. */
export function readPhilMedium(raw: unknown): PhilMedium {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'voice' ? 'voice' : 'text';
}

/** Allowlist read of a spoken delivery hint; unknown values return `undefined`. */
export function readPhilVoiceDeliveryHint(raw: unknown): PhilVoiceDeliveryHint | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'urgent' || normalized === 'hesitant' || normalized === 'steady') {
    return normalized;
  }
  return undefined;
}

/** What Phil says, and what speech appends, when an answer has structure. */
export const VOICE_DETAILS_ON_SCREEN = 'I put the details on screen.';

/**
 * Spoken-style rules for a voice turn. Citation markers stay in the written
 * answer (the verifier needs them, and `toSpeakableText` removes them from
 * speech), so the directive says so rather than asking the model to drop them.
 */
export const PHIL_VOICE_MEDIUM_RULES =
  'Medium: the person is talking to you by voice and will HEAR your answer read aloud; the ' +
  'full written answer also appears on their screen. Answer in one to three short spoken ' +
  'sentences, the way a colleague would say it out loud. Never read markdown, tables, ' +
  'bullet lists, headings, links, URLs, or raw record ids aloud. Keep citation markers in ' +
  'your written answer exactly as the citation rules require; they stay on screen and are ' +
  'never spoken. When the answer has structure (a list, a table, figures to compare, a ' +
  `draft), give the one-sentence gist and say "${VOICE_DETAILS_ON_SCREEN}" ` +
  'Voice can never approve, submit, send, pay, or change anything. For any consequential ' +
  'action, say plainly that it is staged and that the person must tap Confirm on screen to ' +
  'go ahead; never say it is done.';

/**
 * The directive the prompt compiler appends for this medium. Empty for text,
 * so a typed turn's prompt is byte-identical to before voice existed.
 */
export function philMediumDirective(
  medium: PhilMedium,
  deliveryHint?: PhilVoiceDeliveryHint,
): string {
  if (medium !== 'voice') return '';
  if (deliveryHint === 'urgent') {
    return `${PHIL_VOICE_MEDIUM_RULES} The speaker sounds brisk and time-pressed: lead with the bottom line in one crisp sentence.`;
  }
  if (deliveryHint === 'hesitant') {
    return `${PHIL_VOICE_MEDIUM_RULES} The speaker sounds unsure: answer calmly and offer one clear next step at a time.`;
  }
  return PHIL_VOICE_MEDIUM_RULES;
}

export interface SpeakableOptions {
  /** Most sentences spoken; extra sentences are dropped (they stay on screen). Default 3. */
  maxSentences?: number;
}

const FENCED_CODE = /```[\s\S]*?(?:```|$)/g;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const LIST_ITEM = /^\s*(?:[-*+•]|\d+[.)])\s+/;
const HEADING = /^\s{0,3}#{1,6}\s+/;
const BLOCKQUOTE = /^\s*>\s?/;
const IMAGE = /!\[([^\]]*)\]\([^)]*\)/g;
const LINK = /\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g;
const CITATION = /\s*\[[a-z_]+:[^\]\s]+\]/gi;
const FOOTNOTE = /\s*\[\^[^\]]+\]/g;
const URL_TEXT = /\b(?:https?:\/\/|wss?:\/\/|www\.)[^\s)]+/gi;
const UUID_TEXT = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const HTML_TAG = /<\/?[a-z][^>]*>/gi;
const INLINE_CODE = /`([^`]*)`/g;
const EMPHASIS = /(\*\*|__|\*|_|~~)(?=\S)([^*_~]*?\S)\1/g;
/** A sentence ends at . ! or ? followed by space, so "$1,200.50" stays whole. */
const SENTENCE_BREAK = /(?<=[.!?])\s+/;
const CONFIRM = /\bconfirm\b/i;

function stripInline(line: string): string {
  return line
    .replace(IMAGE, '$1')
    .replace(LINK, '$1')
    .replace(CITATION, '')
    .replace(FOOTNOTE, '')
    .replace(URL_TEXT, '')
    .replace(UUID_TEXT, '')
    .replace(HTML_TAG, '')
    .replace(INLINE_CODE, '$1')
    .replace(EMPHASIS, '$2')
    .replace(/[*_~`#|]/g, '');
}

function endSentence(text: string): string {
  return /[.!?:;]$/.test(text) ? text : `${text}.`;
}

/**
 * The text to synthesize for a rendered answer: markdown, tables, code, links,
 * URLs, citation markers and raw ids removed, at most `maxSentences` spoken
 * (a sentence asking the person to tap Confirm is always kept), and the
 * on-screen line appended when anything structured was left unspoken. The
 * thread keeps rendering the original text; this never replaces it.
 */
export function toSpeakableText(text: string, options: SpeakableOptions = {}): string {
  const maxSentences = Math.max(1, Math.floor(options.maxSentences ?? 3));
  let hadStructure = false;

  const withoutCode = text.replace(FENCED_CODE, () => {
    hadStructure = true;
    return '\n';
  });

  const spokenLines: string[] = [];
  let listItems = 0;
  for (const rawLine of withoutCode.split(/\r?\n/)) {
    if (TABLE_ROW.test(rawLine) || TABLE_RULE.test(rawLine)) {
      hadStructure = true;
      continue;
    }
    let line = rawLine;
    if (LIST_ITEM.test(line)) {
      listItems += 1;
      line = line.replace(LIST_ITEM, '');
    }
    line = line.replace(HEADING, '').replace(BLOCKQUOTE, '');
    const cleaned = stripInline(line)
      .replace(/\(\s*\)/g, '')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (/[a-z0-9]/i.test(cleaned)) spokenLines.push(endSentence(cleaned));
  }
  if (listItems > 2) hadStructure = true;

  const sentences = spokenLines
    .join(' ')
    .split(SENTENCE_BREAK)
    .map((s) => s.trim())
    .filter((s) => /[a-z0-9]/i.test(s));

  const kept: string[] = [];
  sentences.forEach((sentence, index) => {
    if (index < maxSentences || CONFIRM.test(sentence)) kept.push(sentence);
    else hadStructure = true;
  });

  const spoken = kept.join(' ');
  if (!hadStructure || spoken.includes(VOICE_DETAILS_ON_SCREEN)) return spoken;
  return spoken ? `${spoken} ${VOICE_DETAILS_ON_SCREEN}` : VOICE_DETAILS_ON_SCREEN;
}
