/**
 * Shared Every.org live nonprofit reader and 1-click `#donate` URL builder.
 *
 * Every.org Partner Webhook policy: all disbursements to nonprofits are
 * unrestricted 501(c)(3) cash grants settled on final clearance; any
 * `designation` URL parameter is an advisory donor recommendation only.
 * No `any`. No em dashes.
 */

export const EVERY_ORG_DEFAULT_SUCCESS_URL = 'https://mindlight.studio/giving?donated=1';
export const EVERY_ORG_DESIGNATION_POLICY = 'unrestricted_grant_advisory_designation' as const;

export type EveryOrgFrequency = 'ONCE' | 'MONTHLY' | 'YEARLY';

export interface EveryOrgNonprofitSummary {
  readonly slug: string;
  readonly name: string;
  readonly ein: string | null;
  readonly description: string | null;
  readonly locationAddress: string | null;
  readonly websiteUrl: string | null;
}

const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

const roundCents = (n: number): number => Math.round(n * 100) / 100;

export function encodePartnerMetadataBase64(meta: Record<string, string>): string {
  let binary = '';
  for (const b of new TextEncoder().encode(JSON.stringify(meta))) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

export function normalizeEveryOrgTarget(
  ein: string | null,
  nonprofitId: string,
  slug?: string | null,
): string {
  const cleanSlug = (slug ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleanSlug.length > 0) return cleanSlug;
  const digits = (ein ?? '').replace(/\D/g, '');
  if (digits.length === 9) return digits;
  return nonprofitId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function lookupEveryOrgNonprofit(
  query: string,
  opts?: { apiKey?: string | null; fetchFn?: typeof fetch },
): Promise<EveryOrgNonprofitSummary | null> {
  const trimmed = query.trim();
  const apiKey = (opts?.apiKey ?? Deno.env.get('EVERY_ORG_API_KEY') ?? '').trim();
  if (!trimmed || !apiKey) return null;
  const fetchFn = opts?.fetchFn ?? globalThis.fetch;
  const url = `https://partners.every.org/v0.2/search/${encodeURIComponent(trimmed)}?apiKey=${encodeURIComponent(apiKey)}&take=5`;

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Record<string, unknown>;
    const list = Array.isArray(body.nonprofits)
      ? (body.nonprofits as Array<Record<string, unknown>>)
      : [];
    const targetDigits = trimmed.replace(/\D/g, '');
    const match =
      (targetDigits.length === 9
        ? list.find((n) => String(n.ein ?? '').replace(/\D/g, '') === targetDigits)
        : undefined) ??
      list.find((n) => String(n.slug ?? '').toLowerCase() === trimmed.toLowerCase()) ??
      list[0];
    if (!match) return null;
    const slug = strOrNull(match.slug);
    const name = strOrNull(match.name);
    if (!slug || !name) return null;
    return {
      slug,
      name,
      ein: strOrNull(match.ein),
      description: strOrNull(match.description),
      locationAddress: strOrNull(match.locationAddress),
      websiteUrl: strOrNull(match.websiteUrl),
    };
  } catch {
    return null;
  }
}

export interface BuildEveryOrgDonateLinkInput {
  readonly identifier: string;
  readonly amountDollars?: number | null;
  readonly frequency?: string | null;
  readonly designation?: string | null;
  readonly webhookToken?: string | null;
  readonly partnerDonationId: string;
  readonly partnerMetadata: Record<string, string>;
  readonly successUrl?: string | null;
}

export function buildEveryOrgDonateLink(input: BuildEveryOrgDonateLinkInput) {
  const amount =
    typeof input.amountDollars === 'number' &&
    Number.isFinite(input.amountDollars) &&
    input.amountDollars > 0
      ? roundCents(input.amountDollars)
      : null;
  const freqRaw = (strOrNull(input.frequency) ?? 'ONCE').toUpperCase();
  const frequency: EveryOrgFrequency =
    freqRaw === 'MONTHLY' || freqRaw === 'YEARLY' ? freqRaw : 'ONCE';
  const designationRaw = strOrNull(input.designation);
  const designation = designationRaw ? designationRaw.slice(0, 120) : null;
  const webhookToken = strOrNull(input.webhookToken ?? Deno.env.get('EVERY_ORG_WEBHOOK_TOKEN'));
  const returnUrl = strOrNull(input.successUrl) ?? EVERY_ORG_DEFAULT_SUCCESS_URL;

  const params = new URLSearchParams();
  if (amount !== null) params.set('amount', String(amount));
  if (amount !== null || frequency !== 'ONCE') params.set('frequency', frequency);
  if (designation) params.set('designation', designation);
  if (webhookToken) params.set('webhook_token', webhookToken);
  params.set('partner_donation_id', input.partnerDonationId);
  params.set('partner_metadata', encodePartnerMetadataBase64(input.partnerMetadata));
  params.set('success_url', returnUrl);

  return {
    donateUrl: `https://www.every.org/${encodeURIComponent(input.identifier)}?${params.toString()}#donate`,
    amountDollars: amount,
    frequency,
    designation,
    webhookConfigured: Boolean(webhookToken),
    returnUrl,
  };
}
