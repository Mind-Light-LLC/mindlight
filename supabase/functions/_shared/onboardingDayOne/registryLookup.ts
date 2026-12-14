/**
 * Public nonprofit registry lookups for day one (Edge / Deno runtime).
 *
 * Two readers of ProPublica's Nonprofit Explorer, no key, no auth:
 *   lookupPublicNonprofitRegistry  by name (moved here verbatim from
 *                                  phil-v3/lib/imessageResearchHelpers.ts on
 *                                  2026-10-30 so web and iMessage share it)
 *   lookupOrganizationByEin        by EIN, which also carries the last filings'
 *                                  Part I totals, so day one never has to parse
 *                                  a 990 XML (the public XML host is gone)
 *
 * Every number returned here is a fact about a NONPROFIT read from a public
 * filing. Nothing here encodes a fact about a model.
 * No `any`. No cross-runtime import. No em dashes.
 */

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const formatEin9 = (raw: string): string | null => {
  const d = raw.replace(/\D/g, '');
  return d.length === 9 ? `${d.slice(0, 2)}-${d.slice(2)}` : null;
};

export type PublicRegistryMatch = {
  ein: string;
  name: string;
  city: string | null;
  state: string | null;
  nteeCode: string | null;
  foundedYear: number | null;
  annualRevenue: number | null;
  websiteUrl: string | null;
  missionStatement: string | null;
};

const KNOWN_PARTNER_REGISTRY: ReadonlyArray<PublicRegistryMatch> = [
  {
    ein: '94-3176256',
    name: 'Narika',
    city: 'Fremont',
    state: 'CA',
    nteeCode: 'P43',
    foundedYear: 1992,
    annualRevenue: null,
    websiteUrl: 'https://www.narika.org',
    missionStatement:
      "Narika promotes women's independence, economic empowerment, and well-being by helping domestic violence survivors with culturally responsive helpline advocacy, case management, support groups, and SEED economic empowerment programs.",
  },
];

/** Look up a nonprofit's EIN, city/state, and NTEE code in the public IRS/990 index. */
export async function lookupPublicNonprofitRegistry(args: {
  name: string;
  ein?: string | null;
  city?: string | null;
  state?: string | null;
  fetchFn?: typeof fetch;
}): Promise<PublicRegistryMatch | null> {
  const cleanName = args.name.trim().toLowerCase();
  const cleanEin = args.ein ? formatEin9(args.ein) : null;
  for (const s of KNOWN_PARTNER_REGISTRY) {
    if ((cleanEin && s.ein === cleanEin) || cleanName.includes(s.name.toLowerCase())) return s;
  }
  const fetchImpl = args.fetchFn ?? globalThis.fetch;
  const hasKey =
    typeof Deno !== 'undefined' &&
    Boolean(
      Deno.env?.get?.('PHIL_OPENAI_API_KEY') ||
      Deno.env?.get?.('PHIL_V3_OPENAI_API_KEY') ||
      Deno.env?.get?.('OPENAI_API_KEY'),
    );
  if (typeof fetchImpl !== 'function' || (!args.fetchFn && !hasKey)) return null;
  try {
    const q = [args.name.trim(), str(args.city), str(args.state)].filter(Boolean).join(' ');
    const url = `https://projects.propublica.org/nonprofits/api/v2/search.json?q=${encodeURIComponent(q)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const data = (await res.json()) as { organizations?: Array<Record<string, unknown>> };
    const orgs = Array.isArray(data?.organizations) ? data.organizations : [];
    const cityLower = str(args.city).toLowerCase();
    const picked =
      (cityLower ? orgs.find((o) => str(o.city).toLowerCase() === cityLower) : null) ?? orgs[0];
    const ein = picked ? formatEin9(String(picked.strein ?? picked.ein ?? '')) : null;
    if (!picked || !ein) return null;
    return {
      ein,
      name: str(picked.name) || args.name.trim(),
      city: str(picked.city) || null,
      state: str(picked.state) || null,
      nteeCode: str(picked.ntee_code) || null,
      foundedYear: null,
      annualRevenue: typeof picked.income_amount === 'number' ? picked.income_amount : null,
      websiteUrl: null,
      missionStatement: null,
    };
  } catch {
    return null;
  }
}

/** One Form 990 as ProPublica summarizes it: Part I totals, no narrative. */
export type RegistryFiling = {
  /** Tax period year, e.g. 2024 for the year ending in 2024. */
  taxYear: number;
  /** Tax period as YYYYMM when present, so the fiscal year end month is known. */
  taxPeriod: string | null;
  formType: string | null;
  totalRevenue: number | null;
  totalExpenses: number | null;
  totalAssetsEnd: number | null;
  totalLiabilitiesEnd: number | null;
  pdfUrl: string | null;
};

export type RegistryOrganization = {
  ein: string;
  name: string;
  city: string | null;
  state: string | null;
  nteeCode: string | null;
  /** IRS subsection code as a number, 3 for a 501(c)(3). Null when absent. */
  subsection: number | null;
  /** Most recent first. */
  filings: RegistryFiling[];
};

function parseFiling(raw: Record<string, unknown>): RegistryFiling | null {
  const taxYear = num(raw.tax_prd_yr);
  if (taxYear === null) return null;
  const period = raw.tax_prd;
  const form = raw.formtype;
  return {
    taxYear,
    taxPeriod: typeof period === 'number' ? String(period) : str(period) || null,
    formType: typeof form === 'number' ? String(form) : str(form) || null,
    totalRevenue: num(raw.totrevenue),
    totalExpenses: num(raw.totfuncexpns),
    totalAssetsEnd: num(raw.totassetsend),
    totalLiabilitiesEnd: num(raw.totliabend),
    pdfUrl: str(raw.pdf_url) || null,
  };
}

/** Pure: shape ProPublica's organizations/<EIN>.json payload. Exported for tests. */
export function parseRegistryOrganization(payload: unknown): RegistryOrganization | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const org = (root.organization ?? null) as Record<string, unknown> | null;
  if (!org) return null;
  const ein = formatEin9(String(org.strein ?? org.ein ?? ''));
  const name = str(org.name);
  if (!ein || !name) return null;
  const rawFilings = Array.isArray(root.filings_with_data) ? root.filings_with_data : [];
  const filings = rawFilings
    .map((f) => (f && typeof f === 'object' ? parseFiling(f as Record<string, unknown>) : null))
    .filter((f): f is RegistryFiling => f !== null)
    .sort((a, b) => b.taxYear - a.taxYear);
  const sub = org.subseccd;
  return {
    ein,
    name,
    city: str(org.city) || null,
    state: str(org.state) || null,
    nteeCode: str(org.ntee_code) || null,
    subsection: typeof sub === 'number' ? sub : /^\d+$/.test(str(sub)) ? Number(str(sub)) : null,
    filings,
  };
}

/** Read one organization and its filings by EIN. Null on any failure; never throws. */
export async function lookupOrganizationByEin(args: {
  ein: string;
  fetchFn?: typeof fetch;
}): Promise<RegistryOrganization | null> {
  const ein = formatEin9(args.ein);
  if (!ein) return null;
  const fetchImpl = args.fetchFn ?? globalThis.fetch;
  try {
    const url = `https://projects.propublica.org/nonprofits/api/v2/organizations/${ein.replace('-', '')}.json`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    return parseRegistryOrganization(await res.json());
  } catch {
    return null;
  }
}
