/**
 * Questionnaire descriptor parser, answer normalizer, voice/text multi-slot leapfrog
 * extractor, and coordinator natural-language campaign parser (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import { getLocaleBundle } from './copy.ts';
import type {
  QuestionnaireDescriptorV1,
  QuestionnaireField,
  QuestionnaireFieldType,
  QuestionnaireLocale,
  QuestionnaireOption,
} from './types.ts';

const VALID_FIELD_TYPES = new Set<QuestionnaireFieldType>([
  'short_text',
  'long_text',
  'number',
  'date',
  'single_select',
  'yes_no',
  'email',
  'phone',
  'photo',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YES_RE =
  /^(?:y|yes|yep|yeah|sure|ok|okay|si|sí|claro|oo|sige|có|네|예|نعم|是|好|可以|确认|true|1)$/i;
const NO_RE = /^(?:n|no|nope|nah|ninguna|hindi|wala|không|아니오|아니요|لا|否|不|不是|false|0)$/i;

const TSHIRT_ALIASES: Readonly<Record<string, string>> = {
  xs: 'XS',
  'extra small': 'XS',
  xsmall: 'XS',
  s: 'S',
  sm: 'S',
  small: 'S',
  chica: 'S',
  pequeña: 'S',
  m: 'M',
  med: 'M',
  medium: 'M',
  mediana: 'M',
  m码: 'M',
  l: 'L',
  lg: 'L',
  large: 'L',
  grande: 'L',
  l码: 'L',
  xl: 'XL',
  'extra large': 'XL',
  xlarge: 'XL',
  xl码: 'XL',
  '2xl': '2XL',
  xxl: '2XL',
  'double xl': '2XL',
  '3xl': '3XL',
  xxxl: '3XL',
};

const NONE_SYNONYMS =
  /^(?:none|n\/a|na|no\s+restrictions?|nothing|ninguna|ninguno|wala|无|没有|없음)$/i;

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function slugId(raw: string, fallback: string): string {
  const s = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return s || fallback;
}

export function inferCanonicalProfileKey(fieldId: string, label: string): string | undefined {
  const hay = `${fieldId} ${label}`.toLowerCase();
  if (/\b(?:t[-_\s]?shirt|shirt\s*size|talla|尺码)\b/.test(hay)) return 't_shirt_size';
  if (
    /\b(?:diet(?:ary)?|allerg(?:y|ies)|food\s*restriction|alergia|饮食|bawal\s*sa\s*pagkain)\b/.test(
      hay,
    )
  ) {
    return 'dietary_restrictions';
  }
  if (/\b(?:language|idioma|语言|wika)\b/.test(hay)) return 'preferred_language';
  if (/\b(?:availab(?:le|ility)|shift|station|horario|岗位)\b/.test(hay)) return 'shift_preference';
  return undefined;
}

/** Hydrate a `nonprofit_forms` row into a validated `QuestionnaireDescriptorV1`. */
export function parseQuestionnaireFormRow(
  row: Record<string, unknown>,
): QuestionnaireDescriptorV1 | null {
  const qObj =
    typeof row.questions === 'object' && row.questions !== null && !Array.isArray(row.questions)
      ? (row.questions as Record<string, unknown>)
      : {};
  const rawFields = Array.isArray(qObj.fields)
    ? qObj.fields
    : Array.isArray(row.questions)
      ? row.questions
      : [];
  const title = str(qObj.title) || str(row.title);
  if (!title || rawFields.length === 0) return null;

  const fields: QuestionnaireField[] = [];
  for (let i = 0; i < rawFields.length && i < 20; i += 1) {
    const item = rawFields[i];
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const label = str(f.label || f.question || f.title);
    if (!label) continue;
    const rawType = str(f.type) as QuestionnaireFieldType;
    const type: QuestionnaireFieldType = VALID_FIELD_TYPES.has(rawType) ? rawType : 'short_text';
    const id = slugId(str(f.id), `q_${i + 1}`);
    const options: QuestionnaireOption[] = Array.isArray(f.options)
      ? f.options
          .map((o) => {
            if (typeof o === 'string' && o.trim()) return { value: o.trim(), label: o.trim() };
            if (o && typeof o === 'object') {
              const r = o as Record<string, unknown>;
              const val = str(r.value || r.label);
              const lbl = str(r.label || r.value);
              if (val && lbl) return { value: val, label: lbl };
            }
            return null;
          })
          .filter((o): o is QuestionnaireOption => o !== null)
      : [];
    if (type === 'single_select' && options.length === 0) continue;
    const profileKey = str(f.profileKey) || inferCanonicalProfileKey(id, label);
    fields.push({
      id,
      label,
      type,
      required: f.required !== false,
      ...(str(f.helpText) ? { helpText: str(f.helpText) } : {}),
      ...(options.length > 0 ? { options } : {}),
      ...(profileKey ? { profileKey } : {}),
    });
  }
  if (fields.length === 0) return null;
  const description = str(qObj.description) || str(row.description);
  const confirmationMessage = str(qObj.confirmationMessage) || str(row.confirmation_message);
  return {
    version: 1,
    title,
    ...(description ? { description } : {}),
    ...(confirmationMessage ? { confirmationMessage } : {}),
    fields,
  };
}

/** Ordered 1-at-a-time text prompts for any `QuestionnaireDescriptorV1`. */
export function questionnaireToPromptSequence(descriptor: QuestionnaireDescriptorV1): string[] {
  return descriptor.fields.map((field) => {
    const optional = field.required ? '' : ' (optional)';
    if (field.options?.length) {
      return `${field.label}${optional}: ${field.options.map((o) => o.label).join(', ')}`;
    }
    return `${field.label}${optional}`;
  });
}

export type AnswerValidationResult =
  { ok: true; value: string | number | boolean } | { ok: false; errorText: string };

function matchSingleSelectOption(
  options: readonly QuestionnaireOption[],
  rawInput: string,
): QuestionnaireOption | null {
  const cleaned = rawInput.trim().replace(/^[•\-*]\s*/, '');
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  // Exact value or label match
  const exact = options.find(
    (o) => o.value.toLowerCase() === lower || o.label.toLowerCase() === lower,
  );
  if (exact) return exact;

  // T-shirt alias normalization ("medium", "med", "talla m", "m码" -> "M")
  const strippedShirt = lower
    .replace(/\b(?:t[-_\s]?shirt|shirt|size|talla|camiseta)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const shirtAlias = TSHIRT_ALIASES[lower] ?? TSHIRT_ALIASES[strippedShirt];
  if (shirtAlias) {
    const byShirt = options.find(
      (o) => o.value.toUpperCase() === shirtAlias || o.label.toUpperCase() === shirtAlias,
    );
    if (byShirt) return byShirt;
  }

  // 1-based numeric pick ("1", "2") when options themselves aren't numbers
  if (/^\d+$/.test(cleaned)) {
    const idx = Number.parseInt(cleaned, 10) - 1;
    if (idx >= 0 && idx < options.length) return options[idx];
  }

  // Substring containment when unambiguous (exactly 1 option matches)
  const contains = options.filter((o) => {
    const ol = o.label.toLowerCase();
    const ov = o.value.toLowerCase();
    return (
      (ol.length >= 3 && lower.includes(ol)) ||
      (lower.length >= 3 && ol.includes(lower)) ||
      (ov.length >= 3 && lower.includes(ov))
    );
  });
  return contains.length === 1 ? contains[0] : null;
}

export function normalizeFieldAnswer(
  field: QuestionnaireField,
  rawAnswer: string,
  locale: QuestionnaireLocale,
): AnswerValidationResult {
  const bundle = getLocaleBundle(locale);
  const trimmed = rawAnswer.trim();
  if (!trimmed) {
    return { ok: false, errorText: bundle.requiredFieldHint };
  }

  if (field.type === 'single_select' && field.options?.length) {
    const hit = matchSingleSelectOption(field.options, trimmed);
    if (!hit) {
      return {
        ok: false,
        errorText: bundle.invalidChoice(field.options.map((o) => o.label).join(', ')),
      };
    }
    return { ok: true, value: hit.value };
  }

  if (field.type === 'yes_no') {
    if (YES_RE.test(trimmed)) return { ok: true, value: true };
    if (NO_RE.test(trimmed)) return { ok: true, value: false };
    return { ok: false, errorText: bundle.yesNoHint };
  }

  if (field.type === 'number') {
    const numMatch = trimmed.match(/-?\d+(?:\.\d+)?/);
    const n = numMatch ? Number(numMatch[0]) : Number.NaN;
    if (!Number.isFinite(n)) return { ok: false, errorText: bundle.invalidNumber };
    return { ok: true, value: n };
  }

  if (field.type === 'email') {
    const candidate = trimmed.toLowerCase();
    if (!EMAIL_RE.test(candidate)) return { ok: false, errorText: bundle.invalidEmail };
    return { ok: true, value: candidate };
  }

  if (field.type === 'date') {
    if (DATE_RE.test(trimmed)) return { ok: true, value: trimmed };
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return { ok: true, value: parsed.toISOString().slice(0, 10) };
    }
  }

  if (NONE_SYNONYMS.test(trimmed)) {
    return { ok: true, value: 'None' };
  }
  return { ok: true, value: trimmed.slice(0, 1000) };
}

const DIET_PHRASE_RE =
  /\b(?:vegetarian|vegan|halal|kosher|gluten[- ]?free|dairy[- ]?free|nut[- ]?free|no\s+(?:peanuts?|nuts?|dairy|gluten|pork|shellfish|meat)|peanut\s+allergy|nut\s+allergy|vegetariana|sin\s+(?:maní|mani|gluten|nueces)|bawal\s+mani|素食|清真|花生过敏|无麸质)\b[^,.;\n]*/i;

const SHIRT_UTT_RE =
  /\b(?:(?:size|talla)\s*(xs|s|m|l|xl|2xl|xxl|3xl)|(?:xs|small|medium|med|large|extra\s+large|2xl|xxl)\s+(?:t[-_\s]?shirt|shirt)|(?:\b(xs|2xl|xxl|3xl|xl|small|medium|large)\b)|([sml])\s*码)\b/i;

/**
 * Multi-slot leapfrog extraction for natural spoken voice notes or multi-part text replies
 * (e.g. "Medium shirt, vegetarian no peanuts, and 25 lb crates are fine").
 */
export function extractMultiSlotAnswersFromUtterance(
  fields: readonly QuestionnaireField[],
  utterance: string,
  locale: QuestionnaireLocale,
): Record<string, string | number | boolean> {
  const text = utterance.trim();
  if (!text) return {};
  const clauses = text
    .split(/(?:[,;\n]+|\s+\band\b\s+|\s+\by\b\s+|\s+\bat\b\s+)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  // Only attempt multi-slot leapfrog when there are >= 2 clauses or clear multi-field cues
  const hasShirtCue = SHIRT_UTT_RE.test(text);
  const hasDietCue = DIET_PHRASE_RE.test(text);
  if (clauses.length < 2 && !(hasShirtCue && hasDietCue)) {
    return {};
  }

  const extracted: Record<string, string | number | boolean> = {};
  const usedClauseIdx = new Set<number>();

  for (const field of fields) {
    const pKey = field.profileKey ?? inferCanonicalProfileKey(field.id, field.label);

    if (pKey === 't_shirt_size') {
      for (let i = 0; i < clauses.length; i += 1) {
        if (usedClauseIdx.has(i)) continue;
        const c = clauses[i];
        const m = c.match(SHIRT_UTT_RE) ?? c.match(/^(xs|s|m|l|xl|2xl|xxl|3xl)$/i);
        if (m) {
          const token = (m[1] ?? m[2] ?? m[3] ?? c).trim();
          const res = normalizeFieldAnswer(field, token, locale);
          if (res.ok) {
            extracted[field.id] = res.value;
            usedClauseIdx.add(i);
            break;
          }
        }
      }
      continue;
    }

    if (pKey === 'dietary_restrictions') {
      for (let i = 0; i < clauses.length; i += 1) {
        if (usedClauseIdx.has(i)) continue;
        const c = clauses[i];
        if (
          DIET_PHRASE_RE.test(c) ||
          /\b(?:diet(?:ary)?|allerg|no\s+food\s+allerg|ninguna)\b/i.test(c)
        ) {
          const cleaned = c
            .replace(/^(?:diet(?:ary)?(?:\s+restrictions?)?\s*[:=-]?\s*|i(?:'m|\s+am)\s+)/i, '')
            .trim();
          const res = normalizeFieldAnswer(field, cleaned || c, locale);
          if (res.ok) {
            extracted[field.id] = res.value;
            usedClauseIdx.add(i);
            break;
          }
        }
      }
      continue;
    }

    if (field.type === 'single_select' && field.options?.length) {
      for (let i = 0; i < clauses.length; i += 1) {
        if (usedClauseIdx.has(i)) continue;
        const hit = matchSingleSelectOption(field.options, clauses[i]);
        if (hit) {
          extracted[field.id] = hit.value;
          usedClauseIdx.add(i);
          break;
        }
      }
      continue;
    }

    if (field.type === 'yes_no') {
      for (let i = 0; i < clauses.length; i += 1) {
        if (usedClauseIdx.has(i)) continue;
        const c = clauses[i];
        if (/\b(?:yes|yeah|can\s+lift|comfortable|ok|fine|sí|oo|可以)\b/i.test(c)) {
          extracted[field.id] = true;
          usedClauseIdx.add(i);
          break;
        }
        if (/\b(?:no|cannot|can't|unable|prefer\s+not|hindi|不)\b/i.test(c)) {
          extracted[field.id] = false;
          usedClauseIdx.add(i);
          break;
        }
      }
    }
  }

  return Object.keys(extracted).length >= 2 ? extracted : {};
}

/** Parse inline edit requests during confirmation, e.g. "Change shirt to XL" or "Dietary: vegan". */
export function parseInlineFieldRevision(
  fields: readonly QuestionnaireField[],
  utterance: string,
  locale: QuestionnaireLocale,
): { fieldId: string; value: string | number | boolean } | null {
  const m =
    utterance
      .trim()
      .match(
        /^(?:change|update|set|edit|make|cambiar?|cambia|修改|把|gawing)\s+(.+?)\s+(?:to|a|as|成|改为)\s+(.+)$/i,
      ) ?? utterance.trim().match(/^([a-zA-Z\s_-]{3,32})\s*:\s*(.+)$/);
  if (!m) return null;
  let rawTarget = m[1].trim().toLowerCase();
  let rawValue = m[2].trim();
  // Tagalog "Gawing XL ang shirt" swaps value and target
  if (/^gawing\b/i.test(utterance.trim()) && /\bang\b/i.test(utterance)) {
    const tlMatch = utterance.trim().match(/^gawing\s+(.+?)\s+ang\s+(.+)$/i);
    if (tlMatch) {
      rawValue = tlMatch[1].trim();
      rawTarget = tlMatch[2].trim().toLowerCase();
    }
  }
  const targetField = fields.find((f) => {
    const pk = (f.profileKey ?? '').toLowerCase();
    const lbl = f.label.toLowerCase();
    return (
      lbl.includes(rawTarget) ||
      rawTarget.includes(f.id.replace(/_/g, ' ')) ||
      (pk.includes('shirt') && /shirt|size|talla|尺码/.test(rawTarget)) ||
      (pk.includes('diet') && /diet|allerg|food|comida|饮食|pagkain/.test(rawTarget))
    );
  });
  if (!targetField) return null;
  const normalized = normalizeFieldAnswer(targetField, rawValue, locale);
  return normalized.ok ? { fieldId: targetField.id, value: normalized.value } : null;
}

export interface ParsedCoordinatorQuestionnaireIntent {
  readonly title: string;
  readonly audience: 'volunteers' | 'participants' | 'all';
  readonly descriptor: QuestionnaireDescriptorV1;
}

const DISPATCH_INTENT_RE =
  /\b(?:ask|survey|text|poll|check\s+in\s+with|send\s+(?:a\s+)?questionnaire\s+to)\s+(?:all\s+|our\s+|saturday'?s\s+|sunday'?s\s+|the\s+)?(volunteers?|participants?|residents?|clients?|everyone|cohort|shift\s+volunteers?)\s+(?:about\s+|for\s+|their\s+|what\s+)?(.+)/i;

function buildFieldFromTopic(topicRaw: string, index: number): QuestionnaireField | null {
  const topic = topicRaw
    .replace(/^(?:their|your|what(?:\s+is)?|any|and\s+whether|whether)\s+/i, '')
    .replace(/[.?!]+$/, '')
    .trim();
  if (topic.length < 2) return null;
  const lower = topic.toLowerCase();

  if (/\b(?:t[-_\s]?shirt|shirt\s*size)\b/.test(lower)) {
    return {
      id: 't_shirt_size',
      label: 'What T-shirt size should we set aside for you?',
      type: 'single_select',
      required: true,
      profileKey: 't_shirt_size',
      options: ['S', 'M', 'L', 'XL', '2XL'].map((s) => ({ value: s, label: s })),
    };
  }
  if (/\b(?:diet(?:ary)?|allerg(?:y|ies)|food\s*restriction)\b/.test(lower)) {
    return {
      id: 'dietary_restrictions',
      label: 'Any dietary restrictions or food allergies? (or reply None)',
      type: 'short_text',
      required: true,
      profileKey: 'dietary_restrictions',
    };
  }
  const orSplit = topic.split(/\s+or\s+(?:prefer\s+|do\s+you\s+prefer\s+)?/i);
  if (orSplit.length === 2 && orSplit[0].length <= 48 && orSplit[1].length <= 48) {
    const optA = orSplit[0].replace(/^(?:they\s+can\s+|you\s+can\s+|can\s+you\s+)/i, '').trim();
    const optB = orSplit[1].trim();
    if (optA && optB) {
      return {
        id: slugId(optA, `q_${index + 1}`),
        label: `${topic.charAt(0).toUpperCase()}${topic.slice(1)}?`,
        type: 'single_select',
        required: true,
        options: [
          { value: optA, label: optA },
          { value: optB, label: optB },
        ],
      };
    }
  }
  if (/^(?:they\s+can|can\s+they|can\s+you|are\s+they|do\s+they)\b/i.test(topic)) {
    const cleanQ = topic
      .replace(/^they\s+can\b/i, 'Can you')
      .replace(/^can\s+they\b/i, 'Can you')
      .replace(/^are\s+they\b/i, 'Are you')
      .replace(/^do\s+they\b/i, 'Do you');
    return {
      id: slugId(cleanQ, `q_${index + 1}`),
      label: `${cleanQ.charAt(0).toUpperCase()}${cleanQ.slice(1)}?`,
      type: 'yes_no',
      required: true,
    };
  }
  const niceLabel = /\?$/.test(topic) ? topic : `What is your ${topic}?`;
  return {
    id: slugId(topic, `q_${index + 1}`),
    label: `${niceLabel.charAt(0).toUpperCase()}${niceLabel.slice(1)}`,
    type: 'short_text',
    required: true,
  };
}

/** Parse a coordinator instruction like "Ask Saturday's volunteers their T-shirt size and dietary restrictions". */
export function parseCoordinatorQuestionnaireDispatchIntent(
  prompt: string,
): ParsedCoordinatorQuestionnaireIntent | null {
  const cleaned = prompt.trim().replace(/\s+/g, ' ');
  const m = cleaned.match(DISPATCH_INTENT_RE);
  if (!m) return null;
  const rawTarget = m[1].toLowerCase();
  const rawTopics = m[2];
  const audience: 'volunteers' | 'participants' | 'all' = rawTarget.includes('volunteer')
    ? 'volunteers'
    : rawTarget.includes('everyone')
      ? 'all'
      : 'participants';

  const parts = rawTopics
    .split(
      /(?:,\s*(?:and\s+)?|\s+and\s+(?=(?:their|whether|any|what|t[-_\s]?shirt|shirt|dietary|allerg|can\s+|if\s+)))/i,
    )
    .map((p) => p.trim())
    .filter(Boolean);
  const fields = parts
    .map((p, idx) => buildFieldFromTopic(p, idx))
    .filter((f): f is QuestionnaireField => f !== null);
  if (fields.length === 0) return null;

  const title =
    audience === 'volunteers'
      ? 'Volunteer Check-In Questionnaire'
      : 'Community Check-In Questionnaire';
  return {
    title,
    audience,
    descriptor: {
      version: 1,
      title,
      description: 'Reply one question at a time by text or send one voice note in your language.',
      fields,
    },
  };
}
