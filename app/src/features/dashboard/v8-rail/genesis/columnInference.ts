import type { GenesisAudience, GenesisColumnType, SheetColumn } from './genesisTypes';

const MAX_CHOICE_DISTINCT = 8;
const MIN_CHOICE_ROWS = 4;
const LONG_TEXT_AVG_LEN = 80;
const MATCH_RATIO_THRESHOLD = 0.75;

const PHONE_RE = /^\+?[\d\s().-]{7,20}$/;
const NUMBER_RE = /^[+-]?\$?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$/;
const ISO_DATE_RE = /^\d{4}-\d{1,2}-\d{1,2}(?:[T\s].*)?$/;
const SLASH_DATE_RE = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
const MONTH_DATE_RE =
  /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{2,4})?$/i;

const LEADERSHIP_HEADER_RE =
  /\b(?:ssn|social\s*security|salary|pay\s*rate|wage|wages|compensation)\b/i;
const DIRECTORS_HEADER_RE =
  /\b(?:note|notes|case|cases|diagnosis|diagnoses|medical|clinical|counseling)\b/i;
const STAFF_HEADER_RE =
  /\b(?:phone|tel|mobile|cell|email|e-mail|address|street|dob|birth|birthdate|income)\b/i;

const PHONE_HEADER_HINT_RE = /\b(?:phone|tel|mobile|cell|fax)\b/i;
const DATE_HEADER_HINT_RE =
  /\b(?:date|contact|created|updated|started|ended|due|deadline|expir|dob|birth)\b/i;

function isPhoneValue(value: string): boolean {
  if (isDateValue(value)) return false;
  if (!PHONE_RE.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function isNumberValue(value: string): boolean {
  return NUMBER_RE.test(value);
}

function isDateValue(value: string): boolean {
  return ISO_DATE_RE.test(value) || SLASH_DATE_RE.test(value) || MONTH_DATE_RE.test(value);
}

/**
 * Default viewer scope for a column based on sensitive header patterns.
 * Uses the four live viewer scopes from viewCardsApi.ts.
 */
export function inferColumnAudience(header: string): GenesisAudience {
  const normalized = header.trim();
  if (!normalized) return 'all_allowed';
  if (LEADERSHIP_HEADER_RE.test(normalized)) return 'leadership_only';
  if (DIRECTORS_HEADER_RE.test(normalized)) return 'directors_and_up';
  if (STAFF_HEADER_RE.test(normalized)) return 'staff_and_up';
  return 'all_allowed';
}

export interface InferredColumnType {
  type: GenesisColumnType;
  choiceOptions?: readonly string[];
}

/**
 * Pure type inference for a single column from its header and non-empty cell strings.
 * Order: Phone -> Number -> Date -> Choice (<= 8 distinct) -> Long text (avg > 80 chars) -> Text.
 */
export function inferColumnType(header: string, rawValues: readonly string[]): InferredColumnType {
  const values = rawValues.map((v) => v.trim()).filter((v) => v.length > 0);
  if (values.length === 0) {
    if (PHONE_HEADER_HINT_RE.test(header)) return { type: 'phone' };
    if (DATE_HEADER_HINT_RE.test(header)) return { type: 'date' };
    return { type: 'text' };
  }

  const total = values.length;
  const phoneCount = values.filter(isPhoneValue).length;
  if (
    phoneCount / total >= MATCH_RATIO_THRESHOLD &&
    (PHONE_HEADER_HINT_RE.test(header) || values.some((v) => /[-()\s+]/.test(v)))
  ) {
    return { type: 'phone' };
  }

  const numberCount = values.filter(isNumberValue).length;
  if (numberCount / total >= MATCH_RATIO_THRESHOLD) {
    return { type: 'number' };
  }

  const dateCount = values.filter(isDateValue).length;
  if (dateCount / total >= MATCH_RATIO_THRESHOLD) {
    return { type: 'date' };
  }

  const distinct: string[] = [];
  const seen = new Set<string>();
  for (const val of values) {
    if (!seen.has(val)) {
      seen.add(val);
      distinct.push(val);
    }
  }
  const avgLength = values.reduce((acc, v) => acc + v.length, 0) / total;

  if (
    distinct.length >= 2 &&
    distinct.length <= MAX_CHOICE_DISTINCT &&
    total >= MIN_CHOICE_ROWS &&
    distinct.length < total &&
    avgLength <= LONG_TEXT_AVG_LEN
  ) {
    return { type: 'choice', choiceOptions: distinct };
  }

  if (avgLength > LONG_TEXT_AVG_LEN) {
    return { type: 'long_text' };
  }

  return { type: 'text' };
}

export function inferSheetColumn(header: string, rawValues: readonly string[]): SheetColumn {
  const inferred = inferColumnType(header, rawValues);
  const audience = inferColumnAudience(header);
  if (inferred.choiceOptions) {
    return {
      header,
      type: inferred.type,
      audience,
      choiceOptions: inferred.choiceOptions,
    };
  }
  return {
    header,
    type: inferred.type,
    audience,
  };
}
