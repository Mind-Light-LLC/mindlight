/**
 * Entity identity, legal form, tax status, and taxonomy primitives (Edge / Deno runtime).
 *
 * Separates statutory identity (EIN under IRC 6109; CA AG Registry), legal form
 * (Corp. Code 5110/7110/9110/18035, Civ. Code 4000, Gov. Code 12585), tax status
 * (IRC 501(c), CA Rev. and Tax. Code 23701d), and activity taxonomy (NTEE P6733 to
 * ICNPO Q124022726). Pure data and deterministic helpers. No I/O, no `any`.
 */

import { isIsoDate, type Authority, type IsoDate } from './packTypes.ts';

export interface IdentitySpec {
  readonly code: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly mask: string;
  readonly pattern: string;
  readonly issuingAuthority: string;
  readonly wikidataProperty: string;
  readonly authority: Authority;
}

export interface TaxStatusSpec {
  readonly code: string;
  readonly label: string;
  readonly wikidataProperty: string | null;
  readonly wikidataQid: string | null;
  readonly authority: Authority;
}

export interface LegalFormSpec {
  readonly code: UsCaLegalFormCode;
  readonly label: string;
  readonly wikidataProperty: string;
  readonly wikidataQid: string | null;
  readonly authority: Authority;
}

export interface NteeIcnpoEntry {
  readonly nteeMajor: NteeMajorCategory;
  readonly nteeLabel: string;
  readonly icnpoCode: IcnpoGroupCode;
  readonly icnpoGroup: number;
  readonly icnpoLabel: string;
  readonly wikidataProperty: 'P6733';
  readonly icnpoWikidataQid: 'Q124022726';
}

export interface NteeToIcnpoResult extends Omit<NteeIcnpoEntry, 'nteeMajor' | 'nteeLabel'> {
  readonly nteeMajor: NteeMajorCategory | null;
  readonly nteeCode: string | null;
}

export interface EntityVsTaxPosture {
  readonly legalFormValid: boolean;
  readonly conflatedTaxTokenInLegalForm: boolean;
  readonly legalForm: string | null;
  readonly taxStatuses: readonly string[];
}

const US_CODE_URL = 'https://www.law.cornell.edu/uscode/text/26';

export const US_IDENTITY_SPEC: IdentitySpec = Object.freeze({
  code: 'ein',
  label: 'Employer Identification Number (EIN)',
  shortLabel: 'EIN',
  mask: 'XX-XXXXXXX',
  pattern: '^\\d{9}$',
  issuingAuthority: 'Internal Revenue Service',
  wikidataProperty: 'P1297',
  authority: Object.freeze({
    citation: 'IRC 6109',
    requirement: 'Exempt orgs must furnish a nine-digit EIN as taxpayer identifying number.',
    url: `${US_CODE_URL}/6109`,
  }),
});

function freezeRecord<K extends string, V>(
  entries: readonly (readonly [K, V])[],
): Readonly<Record<K, V>> {
  return Object.freeze(Object.fromEntries(entries) as Record<K, V>);
}

const mkTax = (
  code: string,
  label: string,
  wikidataProperty: string | null,
  wikidataQid: string | null,
  citation: string,
  requirement: string,
  url: string | null,
): TaxStatusSpec =>
  Object.freeze({
    code,
    label,
    wikidataProperty,
    wikidataQid,
    authority: Object.freeze({ citation, requirement, url }),
  });

const US_TAX_ROWS = [
  ['501c3', 'Q18325436', '3', 'charitable, religious, or educational org'],
  ['501c4', 'Q18325483', '4', 'social welfare civic organization'],
  ['501c5', 'Q97118982', '5', 'labor, agricultural, or horticultural org'],
  ['501c6', 'Q18325460', '6', 'business league or chamber of commerce'],
  ['501c7', 'Q111037101', '7', 'social and recreational club'],
  ['501c19', 'Q111110126', '19', 'veterans post or organization'],
] as const;

export type UsTaxStatusCode = (typeof US_TAX_ROWS)[number][0];

export const US_TAX_STATUSES: Readonly<Record<UsTaxStatusCode, TaxStatusSpec>> = freezeRecord<
  UsTaxStatusCode,
  TaxStatusSpec
>(
  US_TAX_ROWS.map(([c, qid, sub, desc]) => [
    c,
    mkTax(
      c,
      `IRC 501(c)(${sub}) ${desc}`,
      'P13210',
      qid,
      `IRC 501(c)(${sub})`,
      `${desc}.`,
      `${US_CODE_URL}/501`,
    ),
  ]),
);

const CA_FORM_ROWS = [
  ['ca_public_benefit_corp', 'Q130264579', 'Corp. Code 5110', 'CA Public Benefit Corp'],
  ['ca_mutual_benefit_corp', 'Q130264578', 'Corp. Code 7110', 'CA Mutual Benefit Corp'],
  ['ca_religious_corp', 'Q130265036', 'Corp. Code 9110', 'CA Religious Corp'],
  ['ca_cid_association', 'Q130264556', 'Civ. Code 4000', 'CA CID Association'],
  ['ca_unincorporated_association', null, 'Corp. Code 18035', 'CA Unincorporated Association'],
  ['ca_charitable_trust', null, 'Gov. Code 12585', 'CA Charitable Trust'],
] as const;

export type UsCaLegalFormCode = (typeof CA_FORM_ROWS)[number][0];

export const US_CA_LEGAL_FORMS: Readonly<Record<UsCaLegalFormCode, LegalFormSpec>> = freezeRecord<
  UsCaLegalFormCode,
  LegalFormSpec
>(
  CA_FORM_ROWS.map(([code, wikidataQid, citation, label]) => [
    code,
    Object.freeze({
      code,
      label,
      wikidataProperty: 'P1454',
      wikidataQid,
      authority: Object.freeze({ citation, requirement: `${label} (${citation}).`, url: null }),
    }),
  ]),
);

export const US_CA_TAX_STATUSES = Object.freeze({
  ftb_23701d: mkTax(
    'ftb_23701d',
    'California FTB 23701d charitable exemption',
    null,
    null,
    'Rev. and Tax. Code 23701d',
    'California franchise and income tax exemption for charitable organizations.',
    null,
  ),
});

/** Canonical 12 ICNPO groups (Salamon and Anheier; Wikidata Q124022726). Labels are comma-free. */
export const ICNPO_GROUPS = Object.freeze({
  'ICNPO-1': 'Culture and Recreation',
  'ICNPO-2': 'Education and Research',
  'ICNPO-3': 'Health',
  'ICNPO-4': 'Social Services',
  'ICNPO-5': 'Environment',
  'ICNPO-6': 'Development and Housing',
  'ICNPO-7': 'Law and Advocacy',
  'ICNPO-8': 'Philanthropic Intermediaries and Voluntarism Promotion',
  'ICNPO-9': 'International',
  'ICNPO-10': 'Religion',
  'ICNPO-11': 'Business and Professional Associations and Unions',
  'ICNPO-12': 'Not Elsewhere Classified',
} as const);

export type IcnpoGroupCode = keyof typeof ICNPO_GROUPS;

const NTEE_ROWS = [
  ['A', 'Arts, Culture and Humanities', 'ICNPO-1'],
  ['B', 'Education', 'ICNPO-2'],
  ['C', 'Environmental Quality', 'ICNPO-5'],
  ['D', 'Animal-Related', 'ICNPO-5'],
  ['E', 'Healthcare', 'ICNPO-3'],
  ['F', 'Mental Health and Crisis Intervention', 'ICNPO-3'],
  ['G', 'Diseases and Medical Disciplines', 'ICNPO-3'],
  ['H', 'Medical Research', 'ICNPO-3'],
  ['I', 'Crime and Legal-Related', 'ICNPO-7'],
  ['J', 'Employment', 'ICNPO-6'],
  ['K', 'Food, Agriculture and Nutrition', 'ICNPO-4'],
  ['L', 'Housing and Shelter', 'ICNPO-6'],
  ['M', 'Public Safety and Disaster Relief', 'ICNPO-4'],
  ['N', 'Recreation and Sports', 'ICNPO-1'],
  ['O', 'Youth Development', 'ICNPO-4'],
  ['P', 'Human Services', 'ICNPO-4'],
  ['Q', 'International Affairs', 'ICNPO-9'],
  ['R', 'Civil Rights and Social Action', 'ICNPO-7'],
  ['S', 'Community Improvement', 'ICNPO-6'],
  ['T', 'Philanthropy and Grantmaking', 'ICNPO-8'],
  ['U', 'Science and Technology', 'ICNPO-2'],
  ['V', 'Social Science Research', 'ICNPO-2'],
  ['W', 'Public and Societal Benefit', 'ICNPO-7'],
  ['X', 'Religion-Related', 'ICNPO-10'],
  ['Y', 'Mutual and Membership Benefit', 'ICNPO-11'],
  ['Z', 'Unknown or Unclassified', 'ICNPO-12'],
] as const satisfies readonly (readonly [string, string, IcnpoGroupCode])[];

export type NteeMajorCategory = (typeof NTEE_ROWS)[number][0];

export const US_NTEE_TO_ICNPO: Readonly<Record<NteeMajorCategory, NteeIcnpoEntry>> = freezeRecord(
  NTEE_ROWS.map(([nteeMajor, nteeLabel, icnpoCode]) => [
    nteeMajor,
    Object.freeze({
      nteeMajor,
      nteeLabel,
      icnpoCode,
      icnpoGroup: Number(icnpoCode.split('-')[1]),
      icnpoLabel: ICNPO_GROUPS[icnpoCode],
      wikidataProperty: 'P6733' as const,
      icnpoWikidataQid: 'Q124022726' as const,
    }),
  ]),
);

/** Map an NTEE code (P6733) to its canonical ICNPO group (Q124022726), falling back to ICNPO-12. */
export function mapNteeToIcnpo(nteeCode: string | null | undefined): NteeToIcnpoResult {
  const normalized = typeof nteeCode === 'string' ? nteeCode.trim().toUpperCase() : '';
  const major = normalized.slice(0, 1);
  const entry =
    major && Object.hasOwn(US_NTEE_TO_ICNPO, major)
      ? US_NTEE_TO_ICNPO[major as NteeMajorCategory]
      : null;
  const icnpoCode: IcnpoGroupCode = entry ? entry.icnpoCode : 'ICNPO-12';
  return {
    nteeMajor: entry ? entry.nteeMajor : null,
    nteeCode: normalized || null,
    icnpoCode,
    icnpoGroup: entry ? entry.icnpoGroup : 12,
    icnpoLabel: ICNPO_GROUPS[icnpoCode],
    wikidataProperty: 'P6733',
    icnpoWikidataQid: 'Q124022726',
  };
}

const TAX_TOKEN_PATTERN =
  /(?:^|[^a-z0-9])(?:501\s*\(?\s*c\s*\)?(?:\s*\(?\s*\d+\s*\)?)?|(?:ftb[\s_-]*)?23701[a-z0-9]*|tax[\s_-]*exempt)(?:$|[^a-z0-9])/i;

/** True when a string carries a tax-status token rather than a corporate legal form. */
export function isTaxToken(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && TAX_TOKEN_PATTERN.test(trimmed);
}

/** Validate and separate legal form from tax statuses; conflated tax tokens fail legalFormValid. */
export function classifyEntityVsTaxPosture(input: {
  readonly legalForm?: string | null;
  readonly taxStatuses?: readonly string[] | null;
}): EntityVsTaxPosture {
  const rawForm = typeof input.legalForm === 'string' ? input.legalForm.trim() : '';
  const conflatedTaxTokenInLegalForm = rawForm.length > 0 && isTaxToken(rawForm);
  const legalFormValid =
    rawForm.length > 0 &&
    !conflatedTaxTokenInLegalForm &&
    Object.hasOwn(US_CA_LEGAL_FORMS, rawForm);
  const taxStatuses = Array.isArray(input.taxStatuses)
    ? [
        ...new Set(
          input.taxStatuses
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ]
    : [];
  return {
    legalFormValid,
    conflatedTaxTokenInLegalForm,
    legalForm: legalFormValid ? rawForm : null,
    taxStatuses,
  };
}

/** Add one calendar year to an ISO `YYYY-MM-DD` date, clamping Feb 29 to Feb 28 in non-leap years. */
export function addOneYear(date: IsoDate): IsoDate {
  if (!isIsoDate(date)) return '';
  const [year, month, day] = date.split('-');
  const nextYear = String(Number(year) + 1).padStart(4, '0');
  const candidate = `${nextYear}-${month}-${day}`;
  return isIsoDate(candidate) ? candidate : `${nextYear}-02-28`;
}
