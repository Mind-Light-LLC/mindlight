import type { PlannedObject } from './intake.ts';
import type { CanonicalObjectName } from './objects.ts';

/**
 * Column and field names that read as sensitive: health, sex and gender,
 * beliefs, origin, criminal history, government and tax identifiers, bank and
 * card numbers, pay, and birth dates.
 *
 * The commit layer (commitIntake.ts) stores no value from an unmapped column at
 * all, so this list does not decide what is kept there. It decides what is
 * REPORTED: a mapped field whose canonical name or source header reads as
 * sensitive is named on the commit result, so a profile that routes one into
 * stored values cannot do it silently. The mapping itself is left alone.
 *
 * A name is read as words (camelCase and digits split, case folded, punctuation
 * collapsed), so "SSN", "Last4SSN", "Soc. Sec. #" and "DateOfBirth" all match,
 * and words match whole ("tin" is not "Martin", "sex" is not "Sussex"). The list
 * leans broad: a false positive costs one line of the report.
 */
const WORDS = new Set(
  [
    'ssn itin tin passport medicaid medicare ohip taxpayer', // government and tax identifiers
    'bank routing iban cvv cvc', // banking and cards
    'salary salaries wage wages payroll withholding withheld compensation fica overtime', // pay
    'dob birthdate birthday', // birth
    'hiv diagnosis diagnoses medical medication medications health disability disabilities',
    'disabling pregnant pregnancy allergy allergies insurance addiction genetic biometric',
    'gender sex sexuality transgender lgbt lgbtq religion religious faith denomination political',
    'race racial ethnicity ethnic hispanic latino latina latinx',
    'criminal conviction convictions felony arrest arrests incarceration incarcerated parole',
    'probation immigration citizenship undocumented refugee asylum veteran military discharge',
    'income benefits snap wic tanf ssi ssdi', // means-tested support
  ]
    .join(' ')
    .split(' '),
);

/** An employer id names an organization, where it is public; on a person it is a tax id. */
const PERSON_WORDS = new Set(['ein', 'fein']);

/** Sensitive only as the whole name: "SS#", "SIN". */
const SOLE_WORDS = new Set(['ss', 'sin']);

const PHRASES = [
  'social security|soc sec|ss no|ss num|ss number|s s n|social insurance|sin no|sin num|sin number',
  'tax id|tax identification|tax number|national id|national insurance|license number',
  'driver license|drivers license|driver s license|driver licence|drivers licence',
  'driving license|driving licence|dl no|dl num|dl number|licence number',
  'account number|account no|account num|acct number|acct no|acct num',
  'card number|card no|card num|cc number',
  'pay rate|hourly rate|gross pay|net pay|base pay|regular pay|overtime pay|pay stub',
  'federal tax|state tax|local tax|payroll tax|income tax',
  'date of birth|birth date|d o b|place of birth|country of birth',
  'sexual orientation|gender identity|criminal record|criminal history|background check',
  'veteran status|military status|military service|visa status|immigration status',
  'party affiliation|political party|trade union|union member|union membership|labor union',
]
  .join('|')
  .split('|')
  .map((phrase) => phrase.split(' '));

/** Phrases run together: nine letters or more match anywhere, shorter only at the end. */
const RUN_TOGETHER = (
  'socialsecurity accountnumber cardnumber routingnumber dateofbirth birthdate veteranstatus ' +
  'taxid payrate grosspay netpay driverslicense driverlicense passportnumber ' +
  'sexualorientation criminalrecord hivstatus'
).split(' ');

function words(name: string): string[] {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const hasRun = (list: readonly string[], phrase: readonly string[]) =>
  list.some((_, i) => phrase.every((word, j) => list[i + j] === word));

export function isSensitiveName(name: string, isPerson = false): boolean {
  const list = words(name);
  if (list.length === 1 && SOLE_WORDS.has(list[0])) return true;
  const hit = list.some(
    // A food bank is the sector's own partner, not a bank account.
    (w, i) =>
      (WORDS.has(w) && !(w === 'bank' && list[i - 1] === 'food')) ||
      (isPerson && PERSON_WORDS.has(w)),
  );
  if (hit || PHRASES.some((phrase) => hasRun(list, phrase))) return true;
  const compact = list.join('');
  return RUN_TOGETHER.some((p) => compact.endsWith(p) || (p.length >= 9 && compact.includes(p)));
}

export interface SensitiveMapping {
  object: CanonicalObjectName;
  /** Canonical field the value is stored under. */
  field: string;
  /** Source column the value came from, or null when a profile default filled it. */
  header: string | null;
}

/** Every planned field whose canonical name or source header reads as sensitive. */
export function sensitiveMappedFields(objects: readonly PlannedObject[]): SensitiveMapping[] {
  return objects.flatMap((planned) => {
    const isPerson = planned.object === 'person';
    const flagged = planned.fields.filter(
      (f) =>
        isSensitiveName(f.canonicalField, isPerson) ||
        (f.sourceHeader !== null && isSensitiveName(f.sourceHeader, isPerson)),
    );
    return flagged.map((f) => ({
      object: planned.object,
      field: f.canonicalField,
      header: f.sourceHeader,
    }));
  });
}
