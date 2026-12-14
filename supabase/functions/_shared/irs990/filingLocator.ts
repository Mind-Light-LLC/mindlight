/**
 * filingLocator.ts — shared IRS 990 filing locator (EIN -> fetchable XML).
 *
 * HONEST STATE OF THE PUBLIC SOURCES (verified 2026-07-09, unchanged for 990-PF):
 *
 *   1. EIN -> OBJECT_ID + tax year.  ProPublica's Nonprofit Explorer API is a
 *      LIVE, free, no-key runtime index (also used by nonprofit-api `enrich`).
 *      Its org JSON exposes `organization.latest_object_id` (the e-file
 *      OBJECT_ID) and per-filing `tax_prd_yr`. For a private foundation this
 *      latest object is its most recent 990-PF.
 *        GET https://projects.propublica.org/nonprofits/api/v2/organizations/<EIN>.json
 *
 *   2. OBJECT_ID -> a single raw XML file.  This is the WEAK hop:
 *        - The legacy AWS S3 per-object URL
 *          (https://s3.amazonaws.com/irs-form-990/<OBJECT_ID>_public.xml) is GONE
 *          (AWS Registry of Open Data discontinued the dataset; returns 404).
 *        - The IRS now ships only large MONTHLY BATCH ZIPs plus a per-year index
 *          CSV: https://apps.irs.gov/pub/epostcard/990/xml/<YEAR>/index_<YEAR>.csv.
 *          The individual <OBJECT_ID>_public.xml lives inside <XML_BATCH_ID>.zip
 *          (50 to 500 MB), which this header long described as impractical to
 *          pull per-EIN in an Edge function.
 *
 *   3. THAT LAST CLAIM IS OBSOLETE (re-verified 2026-07-24). apps.irs.gov answers
 *      a Range request on those archives with `HTTP 206` + `accept-ranges: bytes`,
 *      so a single member is a few small reads, not a full download. Measured on
 *      a 151.8 MB archive: 2.0 MB / 3 requests once for the central directory,
 *      then ~10 to 75 KB / 2 requests per filing. See
 *      `batchZipMember.ts` (effects) + `zipCentralDirectory.ts` (pure offsets).
 *      PREFER that path over a mirror; the CSV index's XML_BATCH_ID column names
 *      the archive to read.
 *
 * The older escape hatch remains for ad-hoc use: OBJECT_ID -> XML is also a
 * DOCUMENTED, CONFIGURABLE contract via the `IRS_990_XML_BASE` env template
 * (`{objectId}` is substituted). Point it at a mirror / CDN that serves
 * `<OBJECT_ID>_public.xml`, OR feed a raw `xmlUrl` / `xml` in the caller request.
 * Every network step is SSRF-guarded and capped; failures return a structured
 * reason.
 *
 * Known dead ends, so nobody re-tests them: the `irs-form-990` S3 bucket still
 * answers but is EMPTY (`KeyCount=0`), the per-year index JSON variant 404s for
 * every year, and ProPublica's per-object XML download is behind a bot wall (403
 * "Security Check"), so it cannot serve as the mirror.
 *
 * This is the shared 990 infrastructure used by 990-PF foundation ingestion.
 * (`ingest-990-officers` carries a private near-duplicate that can adopt this
 * later; it is intentionally left untouched here.)
 *
 * No `any`. Strict Deno. No em dashes.
 */

import { fetchGuardedRedirects, isPublicHttpUrl } from '../ssrfGuard.ts';

/** Default single-file XML URL template (legacy documented shape). */
const DEFAULT_XML_BASE = 'https://s3.amazonaws.com/irs-form-990/{objectId}_public.xml';

const PROPUBLICA_ORG_URL = (ein: string) =>
  `https://projects.propublica.org/nonprofits/api/v2/organizations/${ein}.json`;

/** Max bytes we will read from a filing XML response (defensive cap ~16 MB). */
const MAX_XML_BYTES = 16 * 1024 * 1024;

const FETCH_TIMEOUT_MS = 15_000;

export interface FilingLocation {
  objectId: string | null;
  taxYear: number | null;
  xmlUrl: string;
  /** Documented contract label recorded on the ingest result for traceability. */
  contract: string;
}

export type ResolveFilingResult =
  { ok: true; location: FilingLocation } | { ok: false; reason: string };

/** Strip an EIN to 9 digits; empty string when not a valid EIN. */
export function normalizeEin(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = String(raw).replace(/\D/g, '');
  return digits.length === 9 ? digits : '';
}

/** Fill the `{objectId}` placeholder in a URL template. */
export function buildXmlUrl(template: string, objectId: string): string {
  return template.replace(/\{objectId\}/g, encodeURIComponent(objectId));
}

interface ProPublicaFiling {
  tax_prd_yr?: number;
}
interface ProPublicaOrgResponse {
  organization?: { latest_object_id?: string | null } | null;
  filings_with_data?: ProPublicaFiling[] | null;
}

/**
 * Resolve EIN -> OBJECT_ID + tax year via the ProPublica Nonprofit Explorer API.
 * Returns nulls (never throws) when ProPublica is unreachable or has no e-file
 * object for the org.
 */
async function resolveObjectIdFromProPublica(
  ein: string,
  fetchImpl: typeof fetch,
): Promise<{ objectId: string | null; taxYear: number | null }> {
  try {
    const resp = await fetchImpl(PROPUBLICA_ORG_URL(ein), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!resp.ok) return { objectId: null, taxYear: null };
    const data = (await resp.json()) as ProPublicaOrgResponse;
    const rawObjectId = data.organization?.latest_object_id ?? null;
    const objectId =
      typeof rawObjectId === 'string' && rawObjectId.trim() ? rawObjectId.trim() : null;
    const firstFiling = Array.isArray(data.filings_with_data) ? data.filings_with_data[0] : null;
    const taxYear =
      firstFiling && Number.isInteger(firstFiling.tax_prd_yr)
        ? Number(firstFiling.tax_prd_yr)
        : null;
    return { objectId, taxYear };
  } catch {
    return { objectId: null, taxYear: null };
  }
}

/**
 * Resolve the fetchable XML location for an org's most recent e-filed return.
 *
 * `directXmlUrl` short-circuits the index lookup (a batch worker or a mirror can
 * supply a single-file URL directly). Otherwise the ProPublica index resolves
 * the OBJECT_ID, and `xmlBaseTemplate` (env `IRS_990_XML_BASE`) builds the URL.
 */
export async function resolveFilingLocation(input: {
  ein: string;
  directXmlUrl?: string | null;
  xmlBaseTemplate?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<ResolveFilingResult> {
  const fetchImpl = input.fetchImpl ?? fetch;

  if (input.directXmlUrl) {
    if (!isPublicHttpUrl(input.directXmlUrl)) {
      return { ok: false, reason: 'Provided xmlUrl is not a fetchable public http(s) URL.' };
    }
    return {
      ok: true,
      location: {
        objectId: null,
        taxYear: null,
        xmlUrl: input.directXmlUrl,
        contract: 'caller-supplied-xml-url',
      },
    };
  }

  const ein = normalizeEin(input.ein);
  if (!ein) return { ok: false, reason: 'A valid 9-digit EIN is required to locate a filing.' };

  const { objectId, taxYear } = await resolveObjectIdFromProPublica(ein, fetchImpl);
  if (!objectId) {
    return {
      ok: false,
      reason:
        'No e-file OBJECT_ID found via ProPublica for this EIN (org may be paper-filed or not yet indexed).',
    };
  }

  const template = (input.xmlBaseTemplate ?? '').trim() || DEFAULT_XML_BASE;
  const xmlUrl = buildXmlUrl(template, objectId);
  if (!isPublicHttpUrl(xmlUrl)) {
    return {
      ok: false,
      reason: `Configured IRS_990_XML_BASE produced a non-public URL: ${xmlUrl}`,
    };
  }

  return {
    ok: true,
    location: {
      objectId,
      taxYear,
      xmlUrl,
      contract:
        template === DEFAULT_XML_BASE ? 'default-legacy-s3-template' : 'configured-xml-base',
    },
  };
}

export type FetchXmlResult = { ok: true; xml: string } | { ok: false; reason: string };

/**
 * Fetch a filing XML document with SSRF-guarded redirects, a timeout, and a byte
 * cap. Returns a structured reason on any non-OK / oversized / unreachable case.
 */
export async function fetchFilingXml(xmlUrl: string): Promise<FetchXmlResult> {
  try {
    const resp = await fetchGuardedRedirects(xmlUrl, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: 'application/xml, text/xml' },
    });
    if (!resp.ok) {
      await resp.body?.cancel().catch(() => {});
      return { ok: false, reason: `Filing XML fetch returned HTTP ${resp.status}.` };
    }
    const lengthHeader = Number(resp.headers.get('content-length') ?? '');
    if (Number.isFinite(lengthHeader) && lengthHeader > MAX_XML_BYTES) {
      await resp.body?.cancel().catch(() => {});
      return { ok: false, reason: 'Filing XML exceeds the size cap.' };
    }
    const xml = await resp.text();
    if (xml.length > MAX_XML_BYTES)
      return { ok: false, reason: 'Filing XML exceeds the size cap.' };
    if (!xml.trim()) return { ok: false, reason: 'Filing XML response was empty.' };
    return { ok: true, xml };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: `Filing XML fetch failed: ${message}` };
  }
}
