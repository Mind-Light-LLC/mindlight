import type { Transform } from './profile.ts';

/**
 * Cell-level transforms. Pure, total, and never throwing: a cell that cannot be
 * parsed returns null rather than failing the row.
 *
 * That choice is deliberate. These files come out of systems that let staff type
 * into them for a decade, so a date column reliably contains a handful of blanks,
 * an "n/a", and one cell somebody wrote "see notes" in. Throwing on the first
 * would reject a 40,000 row pantry export over four cells. Returning null lets
 * the row land with that field empty and the residue recording what was there.
 */

/** Values that mean "no value" across the exports in this sector. */
const BLANKS = new Set(['', '-', 'n/a', 'na', 'none', 'null', 'unknown', 'tbd']);

export function isBlank(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  return BLANKS.has(String(raw).trim().toLowerCase());
}

/**
 * Money, as it actually appears in nonprofit exports.
 *
 * Handles `$1,234.56`, `1 234,56` (European), `(45.00)` for negatives, and a
 * trailing `USD`. A minus anywhere in the cell is a negative, not only a bare
 * leading one: `USD -45.00`, `$-45.00` and the European trailing-minus
 * `45,00-` are all refunds, and the parenthesised negative matters more than
 * it looks. `(45.00)` is how accounting exports write a refunded gift, and
 * reading it as positive silently inflates revenue, which is the single worst
 * failure mode in this whole pipeline because nothing downstream looks wrong.
 * The minus-after-symbol and trailing-minus shapes occur in the same exports:
 * a `-` is never meaningful as anything but a sign in a money cell, and lone
 * `-` is a blank, so treating any `-` as the sign matches what the data means.
 */
export function parseMoney(raw: unknown): number | null {
  if (isBlank(raw)) return null;
  let s = String(raw).trim();

  const negative = /^\(.*\)$/.test(s) || s.includes('-');
  s = s.replace(/[()]/g, '');
  s = s.replace(/[^\d.,]/g, '');
  if (!s) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  /**
   * Which separator is the decimal point.
   *
   * "last comma wins" alone is wrong, and was: it read `$75,000` as European
   * and returned 75. Cents were what hid it, because `$75,000.00` has a dot
   * after the comma and takes the other branch, so every fixture written with
   * cents passed while every whole-dollar amount came back 1000x small. A grant
   * ask, an auction reserve and a pantry poundage are all routinely written
   * whole, and nothing downstream looks wrong afterwards.
   *
   * The disambiguator is the group size. A decimal separator is followed by one
   * or two digits; a thousands separator is followed by exactly three. So a
   * trailing comma group of exactly three digits is grouping, not a decimal,
   * whatever came before it.
   *
   *   75,000     -> 3 digits -> grouping    -> 75000
   *   1.234,56   -> 2 digits -> European    -> 1234.56
   *   1,5        -> 1 digit  -> European    -> 1.5
   *
   * `1.000` with no comma stays 1.0, the US reading. That one is genuinely
   * ambiguous from a single cell and the default is deliberate.
   */
  const digitsAfterComma = lastComma === -1 ? -1 : s.length - lastComma - 1;
  if (lastComma > lastDot && digitsAfterComma !== 3) {
    // European: dots group, comma is the decimal separator.
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }

  const value = Number.parseFloat(s);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

export function parseNumber(raw: unknown): number | null {
  if (isBlank(raw)) return null;
  const value = Number.parseFloat(String(raw).replace(/[^\d.\-]/g, ''));
  return Number.isFinite(value) ? value : null;
}

const TRUE = new Set(['true', 'yes', 'y', '1', 'x', 't', 'checked']);
const FALSE = new Set(['false', 'no', 'n', '0', 'f', 'unchecked']);

export function parseBoolean(raw: unknown): boolean | null {
  if (isBlank(raw)) return null;
  const s = String(raw).trim().toLowerCase();
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  return null;
}

/**
 * Dates, returned as ISO. `dayFirst` disambiguates 03/04/2026, which no
 * heuristic can settle from one cell: it is 3 April in Canada and the UK and
 * 4 March in the US, and both readings are valid dates, so a scan of the column
 * cannot rule either out unless some row has a day above 12. The profile
 * declares it per export rather than the parser guessing per cell.
 */
export function parseDate(raw: unknown, dayFirst = false): string | null {
  if (isBlank(raw)) return null;
  const s = String(raw).trim();

  const numeric = /^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})$/.exec(s);
  if (numeric) {
    const [, a, b, c] = numeric;
    let year: string, month: string, day: string;
    if (a.length === 4) {
      [year, month, day] = [a, b, c];
    } else if (dayFirst) {
      [day, month, year] = [a, b, c];
    } else {
      [month, day, year] = [a, b, c];
    }
    if (year.length === 2) year = `${Number(year) > 70 ? '19' : '20'}${year}`;
    const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    return Number.isNaN(Date.parse(iso)) ? null : iso;
  }

  const parsed = Date.parse(s);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

/**
 * Split a combined name column. Handles "Last, First" and "First Middle Last".
 * Suffixes are kept with the surname, because "Smith Jr" is how the person is
 * addressed and splitting it produces mail that reads "Dear Jr".
 */
export function namePart(raw: unknown, part: 'first' | 'last'): string | null {
  if (isBlank(raw)) return null;
  const s = String(raw).trim().replace(/\s+/g, ' ');

  if (s.includes(',')) {
    const [last, first] = s.split(',', 2).map((x) => x.trim());
    return part === 'last' ? last || null : first || null;
  }

  const words = s.split(' ');
  if (words.length === 1) return part === 'first' ? words[0] : null;
  return part === 'first' ? words[0] : words.slice(1).join(' ');
}

export type CellValue = string | number | boolean | null;

/** Run a cell through a transform chain. Stops at the first null. */
export function applyTransforms(raw: unknown, transforms: readonly Transform[] = []): CellValue {
  let value: CellValue = isBlank(raw) ? null : String(raw).trim();

  for (const t of transforms) {
    if (t.kind === 'constant') {
      value = t.value;
      continue;
    }
    if (value === null) return null;

    switch (t.kind) {
      case 'trim':
        value = String(value).trim();
        break;
      case 'money':
        value = parseMoney(value);
        break;
      case 'number':
        value = parseNumber(value);
        break;
      case 'date':
        value = parseDate(value, t.dayFirst);
        break;
      case 'boolean':
        value = parseBoolean(value);
        break;
      case 'enum': {
        const key = String(value).trim().toLowerCase();
        value = t.values[key] ?? String(value).trim();
        break;
      }
      case 'name_part':
        value = namePart(value, t.part);
        break;
    }
  }

  return value;
}
