/**
 * What a CSV column actually CONTAINS, judged from its values.
 *
 * `autoMapHeaders` reads header names only, and a header name is the least
 * reliable thing in a donor export. Bloomerang writes "Amount", DonorPerfect
 * writes "AMT", a hand-maintained spreadsheet writes "$$", and an org that
 * renamed a column in 2019 writes whatever they felt like. Meanwhile the VALUES
 * in that column are unambiguous: `$1,200.00` is money in every CRM ever
 * exported.
 *
 * So this classifies each column by sampling its cells, and the engine scores a
 * binding on header evidence AND value evidence together. That is what lets it
 * do the two things the header-only version cannot: find a column whose name
 * says nothing ("Ref", "Field7") and REFUSE a column whose name lies.
 *
 * Families exist because numeric-looking shapes are genuinely ambiguous. A zip
 * code and a gift amount are both digits, so `postal` and `money` sit in one
 * family and are never treated as contradicting each other. Only a cross-family
 * disagreement (a column of email addresses under a header reading "Gift Date")
 * is strong enough to overrule a header.
 *
 * Pure. No network, no clock, no randomness.
 */

export type ColumnShape =
  'empty' | 'email' | 'date' | 'money' | 'phone' | 'postal' | 'identifier' | 'text';

export type ShapeFamily = 'email' | 'date' | 'numeric' | 'phone' | 'open';

export interface ColumnProfile {
  header: string;
  shape: ColumnShape;
  family: ShapeFamily;
  /** Share of sampled cells that carried a value, 0..1. */
  fillRate: number;
  /** Share of NON-EMPTY cells matching the winning shape, 0..1. */
  purity: number;
  /** Distinct non-empty values seen, capped by the sample. */
  distinctCount: number;
  sampleValues: string[];
}

/** Cells inspected per column. Enough to be decisive, cheap on a 50k row file. */
const SAMPLE_SIZE = 200;

/** A shape must hold for this share of non-empty cells to win. */
const PURITY_FLOOR = 0.8;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ISO_DATE = /^\d{4}-\d{1,2}-\d{1,2}([ T].*)?$/;
const SLASHED_DATE = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
const NAMED_MONTH_DATE =
  /^(\d{1,2}[ -])?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ ,-]+\d{1,2},?[ ]?\d{0,4}$/i;
/** Optional currency symbol, optional thousands separators, optional parenthesised negative. */
const MONEY = /^\(?\s*[-+]?\s*[$£€¥]?\s*\d{1,3}(,\d{3})*(\.\d+)?\s*\)?$/;
const PLAIN_NUMBER = /^\(?\s*[-+]?\s*[$£€¥]?\s*\d+(\.\d+)?\s*\)?$/;
const POSTAL = /^\d{5}(-\d{4})?$|^[A-Z]\d[A-Z] ?\d[A-Z]\d$|^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;
const PHONE_SHAPE = /^[+(]?[\d\s().-]{7,}$/;

const SHAPE_FAMILIES: Record<ColumnShape, ShapeFamily> = {
  email: 'email',
  date: 'date',
  money: 'numeric',
  postal: 'numeric',
  identifier: 'numeric',
  phone: 'phone',
  text: 'open',
  empty: 'open',
};

export function familyOf(shape: ColumnShape): ShapeFamily {
  return SHAPE_FAMILIES[shape];
}

function isDate(value: string): boolean {
  return ISO_DATE.test(value) || SLASHED_DATE.test(value) || NAMED_MONTH_DATE.test(value);
}

function isMoney(value: string): boolean {
  // A date parses as digits too, so it is excluded before the numeric tests.
  if (isDate(value)) return false;
  return MONEY.test(value) || PLAIN_NUMBER.test(value);
}

function isPhone(value: string): boolean {
  if (!PHONE_SHAPE.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Order is significant. Every test below `email` can match something an earlier
 * test already claimed, so the most specific shapes are asked first and the
 * genuinely ambiguous numeric ones are resolved last.
 */
const SHAPE_TESTS: readonly { shape: ColumnShape; test: (value: string) => boolean }[] = [
  { shape: 'email', test: (v) => EMAIL.test(v) },
  { shape: 'date', test: isDate },
  { shape: 'postal', test: (v) => POSTAL.test(v) },
  { shape: 'money', test: isMoney },
  { shape: 'phone', test: isPhone },
];

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/**
 * An identifier column is one whose values are compact, space-free tokens that
 * are nearly all distinct. That is what a constituent id or a gift id looks
 * like, and it is what separates one from a free-text column such as a note.
 */
function looksLikeIdentifier(values: readonly string[], distinctCount: number): boolean {
  if (values.length < 3) return false;
  if (distinctCount / values.length < 0.9) return false;
  return values.every((value) => value.length <= 24 && !/\s/.test(value));
}

export function profileColumn(header: string, values: readonly unknown[]): ColumnProfile {
  const sampled = values.slice(0, SAMPLE_SIZE).map(cellText);
  const present = sampled.filter((value) => value.length > 0);
  const fillRate = sampled.length === 0 ? 0 : present.length / sampled.length;
  const distinctCount = new Set(present).size;
  const sampleValues = present.slice(0, 3);

  if (present.length === 0) {
    return {
      header,
      shape: 'empty',
      family: 'open',
      fillRate: 0,
      purity: 0,
      distinctCount: 0,
      sampleValues: [],
    };
  }

  for (const { shape, test } of SHAPE_TESTS) {
    const matches = present.filter(test).length;
    const purity = matches / present.length;
    if (purity >= PURITY_FLOOR) {
      return {
        header,
        shape,
        family: familyOf(shape),
        fillRate,
        purity,
        distinctCount,
        sampleValues,
      };
    }
  }

  const shape: ColumnShape = looksLikeIdentifier(present, distinctCount) ? 'identifier' : 'text';
  return {
    header,
    shape,
    family: familyOf(shape),
    fillRate,
    purity: 1,
    distinctCount,
    sampleValues,
  };
}

/** Profiles every header against the parsed rows. */
export function profileColumns(
  headers: readonly string[],
  rows: readonly Record<string, unknown>[],
): ColumnProfile[] {
  return headers.map((header) =>
    profileColumn(
      header,
      rows.map((row) => row[header]),
    ),
  );
}
