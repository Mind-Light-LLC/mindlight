/**
 * Wikidata nonprofit domain model (Edge / Deno runtime).
 *
 * Separates org instance classification (P31), universal ICNPO sectors (P452,
 * Q124022726) with NTEE crosswalk (P6733), state corporate legal forms (P1454)
 * vs tax-exempt statuses (P13210), canonical org_assertions field keys,
 * precision-aware inception dates (P571), dated tenures/money/scale series,
 * and normalized social accounts across 9 Wikidata social properties.
 *
 * Pure types, frozen constants, and deterministic helpers. No I/O. No `any`.
 * No em dashes.
 */

export const ICNPO_SCHEME_QID = 'Q124022726' as const;
export const ORG_INSTANCE_KIND_QIDS = Object.freeze({
  nonprofit_organization: 'Q163740',
  grantmaking_foundation: 'Q130370882',
  fiscal_sponsor: null as string | null,
  chapter: null as string | null,
});
export type OrgInstanceKind = keyof typeof ORG_INSTANCE_KIND_QIDS;
export const ORG_INSTANCE_KINDS = Object.keys(ORG_INSTANCE_KIND_QIDS) as readonly OrgInstanceKind[];

export const ICNPO_CODES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
export type IcnpoCode = (typeof ICNPO_CODES)[number];
export type IcnpoSector = { code: IcnpoCode; group: number; label: string; wikidataQid: string };
const s = (c: IcnpoCode, q: string, l: string): IcnpoSector => ({
  code: c,
  group: Number(c),
  label: l,
  wikidataQid: q,
});

export const ICNPO_SECTORS: Readonly<Record<IcnpoCode, IcnpoSector>> = Object.freeze({
  '1': s('1', 'Q130332686', 'Culture and recreation'),
  '2': s('2', 'Q130370832', 'Education and research'),
  '3': s('3', 'Q130370839', 'Health'),
  '4': s('4', 'Q11588306', 'Social services'),
  '5': s('5', 'Q130370849', 'Environment'),
  '6': s('6', 'Q130370855', 'Development and housing'),
  '7': s('7', 'Q130370861', 'Law, advocacy and politics'),
  '8': s('8', 'Q130370863', 'Philanthropic intermediaries and voluntarism promotion'),
  '9': s('9', 'Q130370864', 'International activities'),
  '10': s('10', 'Q130370869', 'Religious congregations and associations'),
  '11': s('11', 'Q130370871', 'Business and professional associations, unions'),
  '12': s('12', 'Q130370874', 'Not elsewhere classified'),
});

const NTEE_MAJOR_TO_ICNPO: Record<string, IcnpoCode> = {};
'AN BUV EFGH KMOP CD JLS IRW T Q X Y Z'.split(' ').forEach((grp, idx) => {
  for (const ch of grp) NTEE_MAJOR_TO_ICNPO[ch] = String(idx + 1) as IcnpoCode;
});
const NTEE_CODE_PATTERN = /^[A-Z](?:[0-9][0-9A-Z]{0,3})?$/;

/** Map an NTEE code (P6733) to its ICNPO sector, or null when missing/malformed. */
export function resolveIcnpoFromNtee(nteeCode: string | null | undefined): IcnpoSector | null {
  if (typeof nteeCode !== 'string') return null;
  const normalized = nteeCode.trim().toUpperCase();
  if (!NTEE_CODE_PATTERN.test(normalized)) return null;
  const code = NTEE_MAJOR_TO_ICNPO[normalized[0]];
  return code ? ICNPO_SECTORS[code] : null;
}

export const LEGAL_FORM_QIDS = Object.freeze({
  'US-CA:public_benefit_corp': 'Q130264579',
  'US-CA:mutual_benefit_corp': 'Q130264578',
  'US-CA:religious_corp': 'Q130265036',
  'US-CA:cid_association': 'Q130264556',
  'US-CA:unincorporated_association': null as string | null,
  'US-CA:charitable_trust': null as string | null,
  'US:other_state_nonprofit_corp': null as string | null,
});
export type LegalFormCode = keyof typeof LEGAL_FORM_QIDS;
export const LEGAL_FORM_CODES = Object.keys(LEGAL_FORM_QIDS) as readonly LegalFormCode[];

export const TAX_STATUS_QIDS = Object.freeze({
  'US:501c3': 'Q18325436',
  'US:501c4': 'Q18325483',
  'US:501c5': 'Q97118982',
  'US:501c6': 'Q18325460',
  'US:501c7': 'Q111037101',
  'US:501c19': 'Q111110126',
  'US-CA:ftb_23701d': null as string | null,
});
export type TaxStatusCode = keyof typeof TAX_STATUS_QIDS;
export const TAX_STATUS_CODES = Object.keys(TAX_STATUS_QIDS) as readonly TaxStatusCode[];

const TAX_STATUS_CONFUSION_RE =
  /(?:^|[^a-z0-9])(?:501\s*\(?c\)?|23701[a-z0-9()]*)|\btax[\s-]+exempt(?:ion)?\b|\b(?:irs\s+subsection|tax\s+status|509\s*\(?a\)?)\b/i;

/** True when a string describes tax-exempt status rather than corporate legal form. */
export function isTaxStatusMistakenForLegalForm(value: string | null | undefined): boolean {
  return typeof value === 'string' && TAX_STATUS_CONFUSION_RE.test(value.trim());
}

export const FISCAL_BASES = ['audited', 'form_990', 'books', 'budget', 'wikidata'] as const;
export type FiscalBasis = (typeof FISCAL_BASES)[number];
export const ORG_FACT_BASE_KEYS = Object.freeze({
  legalName: 'legal_name',
  ein: 'ein',
  missionStatement: 'mission_statement',
  domicileState: 'domicile_state',
  instanceKind: 'instance_kind',
  icnpoSector: 'icnpo_sector',
  nteeCode: 'ntee_code',
  fieldsOfWork: 'fields_of_work',
  legalForm: 'legal_form',
  taxStatus: 'tax_status',
  formationJurisdiction: 'formation_jurisdiction',
  inceptionDate: 'inception_date',
  wikidataQid: 'wikidata_qid',
  founders: 'founders',
  chairperson: 'chairperson',
  chiefExecutive: 'chief_executive',
  annualRevenue: 'annual_revenue',
  annualExpenditure: 'annual_expenditure',
  totalAssets: 'total_assets',
  netAssets: 'net_assets',
  employees: 'employees',
  members: 'members',
  volunteers: 'volunteers',
  socialAccount: 'social_account',
} as const);
export type OrgFactBaseKey = (typeof ORG_FACT_BASE_KEYS)[keyof typeof ORG_FACT_BASE_KEYS];

/** Format a canonical org_assertions field_key, optionally qualified with @qualifier. */
export function formatOrgFactKey(baseKey: string, qualifier?: string | null): string {
  const base = baseKey.trim();
  if (!base || base.includes('@')) throw new Error(`Invalid org fact baseKey: "${baseKey}"`);
  const qual = typeof qualifier === 'string' ? qualifier.trim() : '';
  return qual ? `${base}@${qual}` : base;
}

/** Parse a canonical org_assertions field_key into baseKey and optional qualifier. */
export function parseOrgFactKey(fieldKey: string): { baseKey: string; qualifier: string | null } {
  const [base, ...rest] = fieldKey.trim().split('@');
  const qualifier = rest.join('@').trim() || null;
  return { baseKey: base.trim(), qualifier };
}

/** Build a fiscal period qualifier for dated org_assertions keys: FY<year>:<basis>. */
export function fiscalPeriodQualifier(fiscalYear: number, basis: FiscalBasis): string {
  if (!Number.isInteger(fiscalYear) || fiscalYear < 1800 || fiscalYear > 2999) {
    throw new RangeError(`Invalid fiscalYear: ${fiscalYear}`);
  }
  return `FY${fiscalYear}:${basis}`;
}

export type InceptionPrecision = 'year' | 'month' | 'day';
export type InceptionDateFact = { date: string; precision: InceptionPrecision };
export type LeadershipRole = 'chairperson' | 'chief_executive';
export type TenureFact = {
  personName: string;
  role: LeadershipRole;
  startDate: string | null;
  endDate: string | null;
};
export type DatedMoneyFact = {
  amount: number;
  currency: string;
  fiscalYear?: number;
  asOf: string;
  basis?: FiscalBasis;
};
export type DatedCountFact = { count: number; asOf: string; basis?: string };

/** Parse an ISO or Wikidata P571 date string while preserving precision honesty. */
export function parseInceptionDate(
  raw: string | null | undefined,
  hint?: InceptionPrecision,
): InceptionDateFact | null {
  if (typeof raw !== 'string') return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T.*)?)?)?$/.exec(raw.trim().replace(/^\+/, ''));
  if (!m) return null;
  const [, yyyy, mm, dd] = m;
  const yr = Number(yyyy),
    mo = Number(mm ?? 0),
    dy = Number(dd ?? 0);
  if (yr < 1000 || yr > 2999 || mo > 12) return null;
  if (mo === 0) return !hint || hint === 'year' ? { date: yyyy, precision: 'year' } : null;
  if (dy === 0)
    return hint === 'day'
      ? null
      : { date: hint === 'year' ? yyyy : `${yyyy}-${mm}`, precision: hint ?? 'month' };
  const dt = new Date(Date.UTC(yr, mo - 1, dy));
  if (dt.getUTCFullYear() !== yr || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== dy)
    return null;
  const p = hint ?? 'day';
  return {
    date: p === 'year' ? yyyy : p === 'month' ? `${yyyy}-${mm}` : `${yyyy}-${mm}-${dd}`,
    precision: p,
  };
}

/** Format an InceptionDateFact to canonical YYYY, YYYY-MM, or YYYY-MM-DD by precision. */
export function formatInceptionDate(fact: InceptionDateFact): string {
  const parsed = parseInceptionDate(fact.date, fact.precision);
  if (!parsed) throw new Error(`Invalid InceptionDateFact: ${fact.date} (${fact.precision})`);
  return parsed.date;
}

export const SOCIAL_PLATFORM_PROPERTIES = Object.freeze({
  x: 'P2002',
  instagram: 'P2003',
  facebook: 'P2013',
  youtube: 'P2397',
  linkedin: 'P4264',
  bluesky: 'P12361',
  tiktok: 'P7085',
  threads: 'P11892',
  mastodon: 'P4033',
} as const);
export type SocialPlatform = keyof typeof SOCIAL_PLATFORM_PROPERTIES;
export type NormalizedSocialAccount = { platform: SocialPlatform; identifier: string; url: string };
export const SOCIAL_PLATFORMS = Object.keys(
  SOCIAL_PLATFORM_PROPERTIES,
) as readonly SocialPlatform[];

const RESERVED_SEGMENTS = new Set(
  'intent share sharer sharer.php share.php sharearticle sharing dialog login login.php signup oauth auth authorize_interaction home home.php explore search i settings psettings hashtag compose privacy tos policies help about legal developer p reel reels stories accounts direct tv watch shorts embed results feed playlist redirect attribution_link account premium live jobs learning uas pulse posts messaging notifications mynetwork foryou following upload tag music activity plugins flx l.php recover'.split(
    ' ',
  ),
);
const SIMPLE_SOCIAL: Readonly<Record<string, readonly [string, RegExp, string]>> = {
  x: ['x.com twitter.com mobile.twitter.com mobile.x.com', /^[A-Za-z0-9_]{1,30}$/, 'x.com/'],
  instagram: ['instagram.com instagr.am', /^[A-Za-z0-9._]{1,30}$/, 'www.instagram.com/'],
  tiktok: ['tiktok.com m.tiktok.com', /^[A-Za-z0-9._]{1,24}$/, 'www.tiktok.com/@'],
  threads: ['threads.net threads.com', /^[A-Za-z0-9._]{1,30}$/, 'www.threads.net/@'],
};
const OTHER_HOSTS: Readonly<Record<string, readonly string[]>> = {
  facebook: ['facebook.com', 'm.facebook.com', 'mbasic.facebook.com', 'fb.com'],
  youtube: ['youtube.com', 'm.youtube.com'],
  linkedin: ['linkedin.com'],
  bluesky: ['bsky.app'],
};
const H80 = /^[A-Za-z0-9._-]{1,80}$/;
const H60 = /^[A-Za-z0-9._-]{1,60}$/;
const stripAt = (v: string): string => (v.startsWith('@') ? v.slice(1) : v);
const isReserved = (v: string): boolean => RESERVED_SEGMENTS.has(v.toLowerCase());

function parseSocialUrl(raw: string): { url: URL; host: string; segs: string[] } | null {
  let c: string | null = null;
  if (/^(?:https?:)?\/\//i.test(raw)) c = raw.replace(/^\/\//, 'https://');
  else if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw)) c = `https://${raw}`;
  if (!c) return null;
  try {
    const url = new URL(c);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const segs = url.pathname.split('/').filter(Boolean);
    return { url, host: url.hostname.toLowerCase().replace(/^www\./, ''), segs };
  } catch {
    return null;
  }
}

/** Normalize a handle or profile URL across the 9 Wikidata social properties. */
export function normalizeSocialIdentifier(
  platform: SocialPlatform,
  rawInput: string | null | undefined,
): NormalizedSocialAccount | null {
  if (typeof rawInput !== 'string') return null;
  const raw = rawInput.trim();
  if (!raw || /\s/.test(raw)) return null;
  const parsed = parseSocialUrl(raw);
  const segs = parsed?.segs ?? [];
  if (parsed && (!segs.length || isReserved(segs[0]))) return null;
  const mk = (id: string, url: string) => ({ platform, identifier: id, url });
  const ok = (id: string, url: string, re: RegExp) =>
    re.test(id) && !isReserved(id) ? mk(id, url) : null;

  if (platform in SIMPLE_SOCIAL) {
    const [hosts, re, prefix] = SIMPLE_SOCIAL[platform];
    if (parsed && (!hosts.split(' ').includes(parsed.host) || segs.length !== 1)) return null;
    const id = stripAt(parsed ? segs[0] : raw);
    return ok(id, `https://${prefix}${id}`, re);
  }
  if (parsed && platform !== 'mastodon' && !OTHER_HOSTS[platform].includes(parsed.host))
    return null;
  if (platform === 'facebook') {
    const fb = 'https://www.facebook.com/';
    if (!parsed) return ok(stripAt(raw), `${fb}${stripAt(raw)}`, H80);
    if (segs[0].toLowerCase() === 'profile.php') {
      const pid = parsed.url.searchParams.get('id')?.trim() ?? '';
      return /^\d+$/.test(pid) ? mk(pid, `${fb}profile.php?id=${pid}`) : null;
    }
    let id = segs.length === 1 ? stripAt(segs[0]) : '';
    if (segs[0] === 'pages' && /^\d+$/.test(segs[2] ?? '')) id = segs[2];
    else if (segs[0] === 'pg' && segs[1]) id = segs[1];
    return ok(id, `${fb}${id}`, H80);
  }
  if (platform === 'youtube') {
    const yt = 'https://www.youtube.com/';
    if (!parsed) {
      if (/^UC[A-Za-z0-9_-]{20,26}$/.test(raw)) return mk(raw, `${yt}channel/${raw}`);
      return ok(stripAt(raw), `${yt}@${stripAt(raw)}`, H60);
    }
    if (segs[0] === 'channel' && /^UC[A-Za-z0-9_-]{10,30}$/.test(segs[1] ?? ''))
      return mk(segs[1], `${yt}channel/${segs[1]}`);
    if ((segs[0] === 'c' || segs[0] === 'user') && segs[1])
      return ok(segs[1], `${yt}${segs[0]}/${segs[1]}`, H60);
    const id = segs[0].startsWith('@') || segs.length === 1 ? stripAt(segs[0]) : '';
    return ok(id, `${yt}@${id}`, H60);
  }
  if (platform === 'linkedin') {
    const bare = raw.replace(/^\/+|\/+$/g, '');
    const parts = parsed ? segs : bare.includes('/') ? bare.split('/') : ['company', stripAt(bare)];
    if (parts.length < 2 || !/^(?:company|school|in|showcase)$/i.test(parts[0])) return null;
    const id = stripAt(parts[1]);
    return ok(id, `https://www.linkedin.com/${parts[0].toLowerCase()}/${id}`, H80);
  }
  if (platform === 'bluesky') {
    if (parsed && (segs.length !== 2 || segs[0].toLowerCase() !== 'profile')) return null;
    const id = stripAt(parsed ? segs[1] : raw);
    const bsky = 'https://bsky.app/profile/';
    if (/^did:(?:plc|web):[A-Za-z0-9._:-]+$/.test(id)) return mk(id, `${bsky}${id}`);
    const norm = id.toLowerCase();
    return norm.includes('..') ? null : ok(norm, `${bsky}${norm}`, /^[a-z0-9][a-z0-9.-]*[a-z0-9]$/);
  }
  if (parsed) {
    const host = parsed.url.hostname.toLowerCase();
    let user = '';
    if (segs.length === 1 && segs[0].startsWith('@')) user = segs[0].slice(1);
    if (segs.length === 2 && segs[0] === 'users') user = segs[1];
    if (!host.includes('.') || !H60.test(user)) return null;
    return mk(`${user}@${host}`, `https://${host}/@${user}`);
  }
  const m = /^([A-Za-z0-9._-]{1,60})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/.exec(stripAt(raw));
  return m ? mk(`${m[1]}@${m[2].toLowerCase()}`, `https://${m[2].toLowerCase()}/@${m[1]}`) : null;
}
