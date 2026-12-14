import { logoDomainFor, logoUrlFor } from './logoLookup';
import type { FederatedNonprofit } from './nonprofitFederatedSearch';

export const GLOBAL_SEARCH_TIMEOUT_MS = 2000;

export interface GlobalSearchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface GlobalSourceRun {
  rows: FederatedNonprofit[];
  ok: boolean;
}

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const ROR_API = 'https://api.ror.org/v2/organizations';

const NONPROFIT_CLASSES = new Set(
  'Q163740,Q79913,Q157031,Q130370882,Q708676,Q484652,Q1926348,Q329349'.split(','),
);
const GENERIC_ORG_CLASSES = new Set(['Q43229', 'Q15911314']);
const EXCLUDED_CLASSES = new Set(['Q5', 'Q4167410', 'Q6256']);

const NONPROFIT_DESC_PATTERN =
  /\b(non-?profit|not-for-profit|charit(?:y|able)|foundation|humanitarian|ngo|non-governmental|aid|relief|philanthrop(?:y|ic))\b/i;

const REGISTRATION_PROPERTIES = 'P1297:US,P3057:GB,P8982:CA,P8980:CA,P3500:AU,P2769:NZ'
  .split(',')
  .map((entry) => entry.split(':') as [string, string]);

function parsePairMap(spec: string): Readonly<Record<string, string>> {
  const map: Record<string, string> = {};
  for (const pair of spec.split(',')) {
    const [k, v] = pair.split(':');
    if (k && v) map[k] = v;
  }
  return map;
}

const WIKIDATA_COUNTRY_QID_TO_ISO2 = parsePairMap(
  'Q30:US,Q145:GB,Q16:CA,Q408:AU,Q664:NZ,Q27:IE,Q183:DE,Q142:FR,Q55:NL,Q39:CH,Q31:BE,Q34:SE,' +
    'Q20:NO,Q35:DK,Q33:FI,Q38:IT,Q29:ES,Q45:PT,Q40:AT,Q36:PL,Q668:IN,Q17:JP,Q884:KR,Q334:SG,' +
    'Q8646:HK,Q928:PH,Q252:ID,Q833:MY,Q869:TH,Q881:VN,Q902:BD,Q843:PK,Q854:LK,Q837:NP,Q258:ZA,' +
    'Q114:KE,Q1033:NG,Q117:GH,Q1036:UG,Q1037:RW,Q924:TZ,Q115:ET,Q79:EG,Q155:BR,Q96:MX,Q414:AR,' +
    'Q739:CO,Q298:CL,Q419:PE,Q800:CR,Q801:IL,Q878:AE,Q212:UA',
);

const CCTLD_TO_ISO2 = parsePairMap(
  'uk:GB,gb:GB,ca:CA,au:AU,nz:NZ,ie:IE,de:DE,fr:FR,nl:NL,ch:CH,be:BE,se:SE,no:NO,dk:DK,fi:FI,' +
    'it:IT,es:ES,pt:PT,at:AT,pl:PL,in:IN,jp:JP,kr:KR,sg:SG,hk:HK,ph:PH,za:ZA,ke:KE,ng:NG,gh:GH,' +
    'ug:UG,br:BR,mx:MX,ar:AR,co:CO,cl:CL,pe:PE,cr:CR,il:IL,ua:UA,us:US',
);

export { formatNonUsCountry } from './nonprofitFormatters';

const isTestOrgName = (name: string): boolean => /\btest\b/i.test(name);

function inferCountryFromWebsite(websiteUrl: string | null): string | null {
  const tld = logoDomainFor(websiteUrl)?.split('.').pop()?.toLowerCase() ?? '';
  return CCTLD_TO_ISO2[tld] ?? null;
}

function makeGlobalRow(
  id: string,
  name: string,
  source: 'wikidata' | 'ror',
  fields: Partial<FederatedNonprofit>,
): FederatedNonprofit {
  return {
    id,
    name,
    source,
    ein: fields.ein ?? null,
    city: fields.city ?? '',
    state: fields.state ?? '',
    country: fields.country ?? null,
    address: '',
    zip: '',
    category: '',
    description: fields.description ?? '',
    logo_url: logoUrlFor(fields.website_url),
    website_url: fields.website_url ?? null,
    owner_id: null,
    is_verified: false,
    total_revenue: null,
    ntee_code: null,
  };
}

async function fetchJsonWithBudget<T>(
  url: string,
  options?: GlobalSearchOptions,
): Promise<T | null> {
  if (options?.signal?.aborted) return null;
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort();
  options?.signal?.addEventListener('abort', onCallerAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? GLOBAL_SEARCH_TIMEOUT_MS,
  );
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onCallerAbort);
  }
}

type WikidataSnak = { mainsnak?: { datavalue?: { value?: unknown } } };
type WikidataClaims = Record<string, WikidataSnak[] | undefined>;
type WikidataEntity = {
  labels?: { en?: { value?: string } };
  descriptions?: { en?: { value?: string } };
  claims?: WikidataClaims;
};
type WikidataHit = { id?: string; label?: string; description?: string };

function claimEntityIds(claims: WikidataClaims, prop: string): string[] {
  const ids: string[] = [];
  for (const snak of claims[prop] ?? []) {
    const val = snak.mainsnak?.datavalue?.value;
    if (val && typeof val === 'object' && 'id' in val && typeof val.id === 'string')
      ids.push(val.id);
  }
  return ids;
}

function claimFirstString(claims: WikidataClaims, prop: string): string | null {
  for (const snak of claims[prop] ?? []) {
    const val = snak.mainsnak?.datavalue?.value;
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

export async function searchWikidataNonprofits(
  query: string,
  options?: GlobalSearchOptions,
): Promise<GlobalSourceRun> {
  const q = query.trim();
  if (q.length < 2) return { rows: [], ok: true };

  const searchUrl = `${WIKIDATA_API}?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&type=item&limit=8&format=json&origin=*`;
  const searchPayload = await fetchJsonWithBudget<{ search?: WikidataHit[] }>(searchUrl, options);
  if (!searchPayload) return { rows: [], ok: false };

  const hits = Array.isArray(searchPayload.search) ? searchPayload.search : [];
  const orderedIds = hits.map((h) => (typeof h.id === 'string' ? h.id.trim() : '')).filter(Boolean);
  if (orderedIds.length === 0) return { rows: [], ok: true };

  const entityUrl = `${WIKIDATA_API}?action=wbgetentities&ids=${encodeURIComponent(orderedIds.join('|'))}&props=labels|descriptions|claims&languages=en&format=json&origin=*`;
  const entityPayload = await fetchJsonWithBudget<{
    entities?: Record<string, WikidataEntity | undefined>;
  }>(entityUrl, options);
  if (!entityPayload) return { rows: [], ok: false };

  const entities = entityPayload.entities ?? {};
  const hitById = new Map(hits.map((h) => [h.id ?? '', h]));
  const rows: FederatedNonprofit[] = [];

  for (const id of orderedIds) {
    const entity = entities[id];
    if (!entity) continue;
    const claims = entity.claims ?? {};
    const p31 = claimEntityIds(claims, 'P31');
    if (p31.some((cls) => EXCLUDED_CLASSES.has(cls))) continue;

    const regMatch = REGISTRATION_PROPERTIES.map(
      ([prop, cc]) => [claimFirstString(claims, prop), cc] as const,
    ).find(([val]) => Boolean(val));
    const registrationId = regMatch?.[0] ?? null;
    const impliedCountry = regMatch?.[1] ?? null;

    const hit = hitById.get(id);
    const description = (entity.descriptions?.en?.value ?? hit?.description ?? '').trim();
    const isNonprofit =
      p31.some((cls) => NONPROFIT_CLASSES.has(cls)) ||
      Boolean(registrationId) ||
      (p31.some((cls) => GENERIC_ORG_CLASSES.has(cls)) && NONPROFIT_DESC_PATTERN.test(description));
    if (!isNonprofit) continue;

    const name = (entity.labels?.en?.value ?? hit?.label ?? '').trim();
    if (!name || isTestOrgName(name)) continue;

    const websiteUrl = claimFirstString(claims, 'P856');
    const p17Country =
      claimEntityIds(claims, 'P17')
        .map((qid) => WIKIDATA_COUNTRY_QID_TO_ISO2[qid])
        .find(Boolean) ?? null;

    rows.push(
      makeGlobalRow(`wikidata_${id}`, name, 'wikidata', {
        ein: registrationId,
        country: p17Country ?? inferCountryFromWebsite(websiteUrl) ?? impliedCountry,
        description,
        website_url: websiteUrl,
      }),
    );
  }

  return { rows: rows.slice(0, 8), ok: true };
}

type RorName = { value?: string; types?: string[]; lang?: string | null };
type RorItem = {
  id?: string;
  status?: string;
  names?: RorName[];
  links?: Array<{ type?: string; value?: string }>;
  locations?: Array<{
    geonames_details?: {
      name?: string;
      country_code?: string;
      country_subdivision_code?: string;
      country_subdivision_name?: string;
    };
  }>;
};

function pickRorDisplayName(names: RorName[] | undefined): string {
  if (!Array.isArray(names) || names.length === 0) return '';
  return (
    names.find((n) => n.types?.includes('ror_display') && n.value?.trim())?.value?.trim() ??
    names
      .find((n) => n.lang === 'en' && n.types?.includes('label') && n.value?.trim())
      ?.value?.trim() ??
    names.find((n) => n.types?.includes('label') && n.value?.trim())?.value?.trim() ??
    names.find((n) => n.value?.trim())?.value?.trim() ??
    ''
  );
}

export async function searchRorNonprofits(
  query: string,
  options?: GlobalSearchOptions,
): Promise<GlobalSourceRun> {
  const q = query.trim();
  if (q.length < 2) return { rows: [], ok: true };

  const url = `${ROR_API}?query=${encodeURIComponent(q)}&filter=types%3Anonprofit`;
  const payload = await fetchJsonWithBudget<{ items?: RorItem[] }>(url, options);
  if (!payload) return { rows: [], ok: false };

  const rows: FederatedNonprofit[] = [];
  for (const item of Array.isArray(payload.items) ? payload.items : []) {
    if (item.status && item.status !== 'active') continue;
    const name = pickRorDisplayName(item.names);
    if (!name || isTestOrgName(name)) continue;

    const slug =
      (item.id ?? '').trim().replace(/^https?:\/\/ror\.org\//i, '') || name.toLowerCase();
    const geo = item.locations?.[0]?.geonames_details;
    const country = geo?.country_code ? geo.country_code.trim().toUpperCase() : null;
    const rawSub = (geo?.country_subdivision_code ?? '').trim();
    const prefix = `${country ?? ''}-`;
    const state = rawSub
      ? rawSub.toUpperCase().startsWith(prefix)
        ? rawSub.slice(prefix.length)
        : rawSub
      : (geo?.country_subdivision_name ?? '').trim();
    const links = Array.isArray(item.links) ? item.links : [];
    const websiteUrl =
      links.find((l) => l.type === 'website' && l.value?.trim())?.value?.trim() ??
      links.find((l) => l.value?.trim())?.value?.trim() ??
      null;

    rows.push(
      makeGlobalRow(`ror_${slug}`, name, 'ror', {
        city: (geo?.name ?? '').trim(),
        state,
        country,
        website_url: websiteUrl,
      }),
    );
  }

  return { rows: rows.slice(0, 8), ok: true };
}
