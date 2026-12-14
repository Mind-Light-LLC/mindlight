/** Browser-side Wikidata Nonprofit Data Model (self-contained pure helpers). */
import { utcDateOnly } from '@lib/orgLocalDate';
import type { OrgAssertionRow } from '@api';

export const ICNPO_SCHEME_QID = 'Q124022726' as const;
export type IcnpoCode = `${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
export type IcnpoSector = { code: IcnpoCode; group: number; label: string; wikidataQid: string };
const splitRows = (s: string) => s.split(';').map((r) => r.split('|'));
const toMap = (s: string) => Object.fromEntries(splitRows(s));
export const ICNPO_OPTIONS: readonly IcnpoSector[] = splitRows(
  '1|Q130332686|Culture and recreation;2|Q130370832|Education and research;3|Q130370839|Health;4|Q11588306|Social services;5|Q130370849|Environment;6|Q130370855|Development and housing;7|Q130370861|Law, advocacy and politics;8|Q130370863|Philanthropic intermediaries and voluntarism promotion;9|Q130370864|International activities;10|Q130370869|Religious congregations and associations;11|Q130370871|Business and professional associations, unions;12|Q130370874|Not elsewhere classified',
).map(([c, q, l]) => ({ code: c as IcnpoCode, group: Number(c), label: l, wikidataQid: q }));
export const ICNPO_SECTORS = Object.fromEntries(ICNPO_OPTIONS.map((s) => [s.code, s])) as Record<
  IcnpoCode,
  IcnpoSector
>;
export const ICNPO_CODES = ICNPO_OPTIONS.map((s) => s.code);
const NTEE_G = 'AN BUV EFGH KMOP CD JLS IRW T Q X Y Z'.split(' ');
export function resolveIcnpoFromNtee(ntee?: string | null): IcnpoSector | null {
  const n = typeof ntee === 'string' ? ntee.trim().toUpperCase() : '';
  return /^[A-Z](?:[0-9][0-9A-Z]{0,3})?$/.test(n)
    ? (ICNPO_OPTIONS[NTEE_G.findIndex((g) => g.includes(n[0]))] ?? null)
    : null;
}

type CO = { value: string; label: string; wikidataQid: string | null; citation: string };
export type TaxStatusOption = CO & { jurisdiction?: 'US' | 'US-CA' };
export type LegalFormOption = CO;
const parseOpts = (s: string) =>
  splitRows(s).map(([value, q, citation, label, j]): TaxStatusOption => ({
    value,
    label,
    wikidataQid: q || null,
    citation,
    ...(j ? { jurisdiction: j as 'US' | 'US-CA' } : {}),
  }));
export const LEGAL_FORM_OPTIONS: readonly LegalFormOption[] = parseOpts(
  'US-CA:public_benefit_corp|Q130264579|Corp. Code 5110|CA Public Benefit Corp;US-CA:mutual_benefit_corp|Q130264578|Corp. Code 7110|CA Mutual Benefit Corp;US-CA:religious_corp|Q130265036|Corp. Code 9110|CA Religious Corp;US-CA:cid_association|Q130264556|Civ. Code 4000|CA CID Association;US-CA:unincorporated_association||Corp. Code 18035|CA Unincorporated Association;US-CA:charitable_trust||Gov. Code 12585|CA Charitable Trust;US:other_state_nonprofit_corp||State nonprofit corp. statute|Other US state nonprofit corp',
);
export const TAX_STATUS_OPTIONS: readonly TaxStatusOption[] = parseOpts(
  'US:501c3|Q18325436|IRC 501(c)(3)|501(c)(3) Charitable, religious, or educational|US;US:501c4|Q18325483|IRC 501(c)(4)|501(c)(4) Social welfare|US;US:501c5|Q97118982|IRC 501(c)(5)|501(c)(5) Labor, agricultural, or horticultural|US;US:501c6|Q18325460|IRC 501(c)(6)|501(c)(6) Business league or chamber|US;US:501c7|Q111037101|IRC 501(c)(7)|501(c)(7) Social and recreational club|US;US:501c19|Q111110126|IRC 501(c)(19)|501(c)(19) Veterans post or organization|US;US-CA:ftb_23701d||Rev. and Tax. Code 23701d|CA FTB 23701d charitable exemption|US-CA',
);
const TAX_RE =
  /(?:^|[^a-z0-9])(?:501\s*\(?\s*c\s*\)?(?:\s*\(?\s*\d+\s*\)?)?|(?:ftb[\s_-]*)?23701[a-z0-9()]*)|\btax[\s-]+exempt(?:ion)?\b|\b(?:irs\s+subsection|tax\s+status|509\s*\(?a\)?)\b/i;
export const isTaxStatusMistakenForLegalForm = (v?: string | null) =>
  typeof v === 'string' && TAX_RE.test(v.trim());
const optLabel = (opts: readonly LegalFormOption[], c?: string | null) =>
  c ? (opts.find((o) => o.value === c)?.label ?? c) : 'Not recorded';
export const legalFormLabel = (c?: string | null) => optLabel(LEGAL_FORM_OPTIONS, c);
export const taxStatusLabel = (c?: string | null) => optLabel(TAX_STATUS_OPTIONS, c);

export type InceptionPrecision = 'year' | 'month' | 'day';
export function parseInceptionValue(raw?: string | null, hint?: InceptionPrecision | null) {
  const m =
    typeof raw === 'string'
      ? /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T.*)?)?)?$/.exec(raw.trim().replace(/^\+/, ''))
      : null;
  const [yr, mo, dy] = m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : [0, 0, 0];
  if (
    !m ||
    yr < 1000 ||
    yr > 2999 ||
    mo > 12 ||
    (!mo && hint && hint !== 'year') ||
    (!dy && hint === 'day')
  )
    return null;
  const iso = utcDateOnly(new Date(Date.UTC(yr, (mo || 1) - 1, dy || 1)));
  if (mo && dy && iso !== `${m[1]}-${m[2]}-${m[3]}`) return null;
  const precision: InceptionPrecision = hint ?? (!mo ? 'year' : !dy ? 'month' : 'day');
  return {
    date:
      precision === 'year' ? m[1] : precision === 'month' ? `${m[1]}-${m[2]}` : m[0].slice(0, 10),
    precision,
  };
}
export function formatInceptionDisplay(d?: string | null, p?: InceptionPrecision | null) {
  const v = parseInceptionValue(d, p);
  if (!v) return '';
  if (v.precision === 'year') return v.date;
  const [yr, mo, dy] = v.date.split('-').map(Number);
  const opt: Intl.DateTimeFormatOptions = {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
    ...(v.precision === 'day' ? { day: 'numeric' } : {}),
  };
  return new Intl.DateTimeFormat('en-US', opt).format(new Date(Date.UTC(yr, mo - 1, dy || 1)));
}

export const FISCAL_BASES = ['audited', 'form_990', 'books', 'budget', 'wikidata'] as const;
export type FiscalBasis = (typeof FISCAL_BASES)[number];
export const FISCAL_BASIS_LABELS = toMap(
  'audited|Audited;form_990|Form 990;books|Internal books;budget|Budget;wikidata|Wikidata',
) as Record<FiscalBasis, string>;
export function fiscalPeriodQualifier(fy: number, basis: FiscalBasis): string {
  if (!Number.isInteger(fy) || fy < 1800 || fy > 2999) throw new RangeError(`Invalid fy: ${fy}`);
  return `FY${fy}:${basis}`;
}
type FinK = 'totalRevenue' | 'donationsReceived' | 'totalAssets' | 'endowment';
export type SeriesMetricKey = FinK | 'employees' | 'members' | 'volunteers';
const SERIES_COLS = toMap(
  'financials.total_revenue|totalRevenue;financials.donations_received|donationsReceived;financials.total_assets|totalAssets;financials.endowment|endowment;governance.employees|employees;governance.members|members;governance.volunteers|volunteers',
) as Record<string, SeriesMetricKey>;
export type ProvenanceRef = {
  providedOrInferred: string;
  sourceSystem: string;
  sourceRecordId: string | null;
};
export type AnnualSeriesCell = ProvenanceRef & {
  value: number;
  assertionId: string;
  fieldKey: string;
};
export type AnnualSeriesEntry = Record<SeriesMetricKey, AnnualSeriesCell | null> & {
  key: string;
  fiscalYear: number;
  basis: FiscalBasis;
  provenanceSources: ProvenanceRef[];
};

const asObj = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const provOf = (r: OrgAssertionRow): ProvenanceRef => ({
  providedOrInferred: r.provided_or_inferred,
  sourceSystem: r.source_system,
  sourceRecordId: r.source_record_id ?? null,
});
function parseNum(r: OrgAssertionRow): number | null {
  const o = asObj(r.value_structured);
  const v = o.amount ?? o.count ?? o.value;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const n = r.value_scalar?.trim() ? Number(r.value_scalar.trim()) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}
export function groupAnnualSeries(input: readonly OrgAssertionRow[]): AnnualSeriesEntry[] {
  const map = new Map<string, AnnualSeriesEntry>();
  const re = /^(.+)@FY(\d{4}):(audited|form_990|books|budget|wikidata)$/;
  const blank = Object.fromEntries(Object.values(SERIES_COLS).map((k) => [k, null]));
  const pKey = (p: ProvenanceRef) =>
    `${p.providedOrInferred}|${p.sourceSystem}|${p.sourceRecordId ?? ''}`;
  for (const r of input) {
    const m = r.valid_to === null ? re.exec(r.field_key) : null;
    const col = m ? SERIES_COLS[m[1]] : undefined;
    const value = col ? parseNum(r) : null;
    if (!m || !col || value === null) continue;
    const [fiscalYear, basis] = [Number(m[2]), m[3] as FiscalBasis];
    const key = `${fiscalYear}:${basis}`;
    const b =
      map.get(key) ??
      ({ ...blank, key, fiscalYear, basis, provenanceSources: [] } as AnnualSeriesEntry);
    if (!map.has(key)) map.set(key, b);
    if (b[col]) continue;
    const p = provOf(r);
    b[col] = { ...p, value, assertionId: r.id, fieldKey: r.field_key };
    if (!b.provenanceSources.some((x) => pKey(x) === pKey(p))) b.provenanceSources.push(p);
  }
  const ord = (x: AnnualSeriesEntry) => x.fiscalYear * 10 - FISCAL_BASES.indexOf(x.basis);
  return [...map.values()].sort((a, b) => ord(b) - ord(a));
}

type Role = 'chief_executive' | 'chairperson';
export type GovernanceTenureEntry = ProvenanceRef & {
  id: string;
  role: Role;
  personName: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  recordedAt: string;
};
export type GroupedGovernanceTenures = {
  currentChiefExecutive: GovernanceTenureEntry | null;
  currentChairperson: GovernanceTenureEntry | null;
  currentTenures: readonly GovernanceTenureEntry[];
  priorTenures: readonly GovernanceTenureEntry[];
  founders: readonly string[];
  foundersAssertion: OrgAssertionRow | null;
};
export function groupGovernanceTenures(
  input: readonly OrgAssertionRow[],
): GroupedGovernanceTenures {
  const [cur, prior]: [GovernanceTenureEntry[], GovernanceTenureEntry[]] = [[], []];
  let foundersAssertion: OrgAssertionRow | null = null;
  for (const r of input) {
    const base = r.field_key.split('@')[0];
    if (base === 'governance.founders' && r.valid_to === null && !foundersAssertion) {
      foundersAssertion = r;
      continue;
    }
    const role = /^governance\.(chief_executive|chairperson)$/.exec(base)?.[1] as Role | undefined;
    const obj = asObj(r.value_structured);
    const personName = str(obj.personName) ?? str(r.value_scalar);
    if (!role || !personName) continue;
    const e: GovernanceTenureEntry = {
      ...provOf(r),
      id: r.id,
      role,
      personName,
      startDate: str(obj.startDate) ?? r.valid_from.slice(0, 10),
      endDate: r.valid_to ? r.valid_to.slice(0, 10) : str(obj.endDate),
      isCurrent: r.valid_to === null,
      recordedAt: r.recorded_at,
    };
    (e.isCurrent ? cur : prior).push(e);
  }
  prior.sort((a, b) => (b.endDate ?? b.recordedAt).localeCompare(a.endDate ?? a.recordedAt));
  const fObj = asObj(foundersAssertion?.value_structured);
  const fRaw = fObj.founders ?? fObj.items ?? foundersAssertion?.value_scalar?.split(/[,;]/);
  const toN = (x: unknown) =>
    str(typeof x === 'string' ? x : (asObj(x).name ?? asObj(x).personName)) ?? '';
  const founders = Array.isArray(fRaw) && foundersAssertion ? fRaw.map(toN).filter(Boolean) : [];
  return {
    currentChiefExecutive: cur.find((t) => t.role === 'chief_executive') ?? null,
    currentChairperson: cur.find((t) => t.role === 'chairperson') ?? null,
    currentTenures: cur,
    priorTenures: prior,
    founders,
    foundersAssertion,
  };
}

export {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORM_PROPERTIES,
  normalizeSocialHandle,
  type NormalizedSocialHandle,
  type SocialPlatform,
} from './socialHandles';
