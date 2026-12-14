/**
 * Client jurisdiction lookups.
 *
 * The browser half of the jurisdiction spine. The server registry
 * (`supabase/functions/_shared/jurisdiction/`) stays the single source of truth;
 * this reads its generated manifest so the two can never drift by hand.
 *
 * WHAT THIS IS FOR, and what it is not. It answers presentational questions: how
 * do we NAME this organization's identifier, what mask does the field wear, does
 * this string look like a valid one, how do we format its money. It deliberately
 * carries no consent rule, no giving rail and no verification decision. Those are
 * enforced server-side, and a client-side copy of them would be a
 * false second opinion that drifts from the one that actually counts.
 *
 * VALIDATION HERE IS A COURTESY, NOT A GATE. `matchesIdentityPattern` exists so a
 * signup form can say "that does not look like a Business Number" before a round
 * trip. The provisioning endpoint validates independently and is the real gate.
 */

import {
  CLIENT_JURISDICTIONS,
  ISO_MONEY_BY_COUNTRY,
  UNKNOWN_JURISDICTION_CODE_TOKEN,
  UNKNOWN_JURISDICTION_TEMPLATE,
  type ClientJurisdictionObligation,
  type ClientJurisdictionProfile,
} from './jurisdictionManifest.generated';

export type {
  ClientJurisdictionProfile,
  ClientJurisdictionObligation,
  ClientObligationId,
  ClientObligationStatus,
} from './jurisdictionManifest.generated';
export { JURISDICTION_MANIFEST_VERSION } from './jurisdictionManifest.generated';

const BY_CODE = new Map<string, ClientJurisdictionProfile>(
  CLIENT_JURISDICTIONS.map((entry) => [entry.code, entry]),
);

/** Every profile, in registry order. For a country picker. */
export const JURISDICTIONS: readonly ClientJurisdictionProfile[] = CLIENT_JURISDICTIONS;

/**
 * The conservative profile for a country the registry does not cover. Mirrors
 * `synthesizeUnknownJurisdiction` on the server: identity by document review, and
 * every capability flag false, so nothing is claimed that cannot be delivered.
 *
 * Money for an unlisted country comes from the generated ISO 4217 table, the
 * same table the server uses. Missing entries use XXX rather than USD.
 */
function unknownProfile(code: string): ClientJurisdictionProfile {
  const normalized = (code || '').trim().toUpperCase() || 'ZZ';
  /*
   * The obligation sentences come from the generated template, not from here.
   * They are derived by `jurisdictionObligations` on the server exactly like
   * every real profile's; the only thing this substitutes is the country code,
   * so the browser never becomes a second author of regulatory prose.
   */
  const fill = (text: string): string =>
    text.split(UNKNOWN_JURISDICTION_CODE_TOKEN).join(normalized);
  const obligations: readonly ClientJurisdictionObligation[] =
    UNKNOWN_JURISDICTION_TEMPLATE.obligations.map((row) => ({
      ...row,
      requirement: fill(row.requirement),
    }));
  const money = ISO_MONEY_BY_COUNTRY[normalized] ?? { currency: 'XXX', locale: 'en' };
  return {
    code: normalized,
    name: `Unrecognized jurisdiction (${normalized})`,
    tier: 'attested_workspace',
    language: 'en',
    currency: money.currency,
    locale: money.locale,
    identityLabel: 'Registration or tax identification number',
    identityShortLabel: 'Registration No.',
    identityMask: null,
    identityPattern: '^[A-Z0-9./-]{4,40}$',
    identityHelpText:
      'Enter the registration or tax number your national authority issued to your organization. We will verify it by document review.',
    identityAuthority: 'National registration authority',
    filingName: null,
    filingAuthority: null,
    registryWired: false,
    grantsWired: false,
    railHeld: true,
    coverageLine: fill(UNKNOWN_JURISDICTION_TEMPLATE.coverageLine),
    obligations,
  };
}

/**
 * Resolve a country code to its profile. Never fails, and never throws: an empty
 * code resolves to the United States, which is correct for the entire pre-spine
 * fleet, and an unknown one gets the conservative fallback.
 */
export function resolveJurisdiction(code: string | null | undefined): ClientJurisdictionProfile {
  const normalized = (code ?? '').trim().toUpperCase();
  if (normalized.length === 0) return BY_CODE.get('US') ?? unknownProfile('US');
  return BY_CODE.get(normalized) ?? unknownProfile(normalized);
}

/** True when the registry has a real profile for this code. */
export function isKnownJurisdiction(code: string | null | undefined): boolean {
  return BY_CODE.has((code ?? '').trim().toUpperCase());
}

/**
 * Strip formatting before matching or storing. Identifiers are written with
 * spaces and hyphens by humans and without them by registers, so both forms have
 * to reach the same value.
 */
export function normalizeIdentifier(raw: string | null | undefined): string {
  return (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
}

/** Does this look like a valid identifier for the jurisdiction? Courtesy check. */
export function matchesIdentityPattern(
  profile: ClientJurisdictionProfile,
  raw: string | null | undefined,
): boolean {
  const candidate = normalizeIdentifier(raw);
  if (candidate.length === 0) return false;
  try {
    return new RegExp(profile.identityPattern).test(candidate);
  } catch {
    // A malformed pattern must not block a signup. The server still validates.
    return true;
  }
}

/**
 * The one sentence a form shows when the identifier does not match. Names the
 * country's own term, which is the entire point: telling a Canadian charity its
 * "EIN" is invalid is worse than saying nothing.
 */
export function identityMismatchMessage(profile: ClientJurisdictionProfile): string {
  const mask = profile.identityMask ? ` It looks like ${profile.identityMask}.` : '';
  return `That does not look like a ${profile.identityLabel}.${mask}`;
}

/**
 * Format an amount in the organization's own currency and locale, disambiguating
 * the dollar sign.
 *
 * THE SUBTLETY THAT MAKES THIS MORE THAN A ONE-LINER. `Intl.NumberFormat` with
 * locale `en-CA` and currency `CAD` returns "$338,410", a BARE dollar sign,
 * because inside Canada that is unambiguous. Inside this product it is not: a
 * Canadian workspace, an Australian one and a US one are the same screens, Phil
 * quotes figures across them, and a bare "$" silently reads as USD. That is a
 * reporting error rather than a formatting preference.
 *
 * So when the symbol would be a bare "$" for anything other than US dollars, this
 * falls back to the ISO code ("CAD 338,410"). Currencies whose symbol is already
 * unambiguous keep it: pounds stay "£1,000", euros stay "€1,000", yen stay
 * "¥1,000". Detection is done on the rendered output rather than a hardcoded list
 * of dollar currencies, so a new one is handled without editing this function.
 */
export function formatJurisdictionMoney(
  profile: ClientJurisdictionProfile,
  amount: number,
  options: { maximumFractionDigits?: number } = {},
): string {
  const maximumFractionDigits = options.maximumFractionDigits ?? 0;
  const format = (currencyDisplay: 'symbol' | 'code'): string =>
    new Intl.NumberFormat(profile.locale, {
      style: 'currency',
      currency: profile.currency,
      currencyDisplay,
      maximumFractionDigits,
    }).format(amount);

  try {
    const native = format('symbol');
    // A "$" with no letter immediately before it is the ambiguous case.
    const bareDollar = /(^|[^A-Za-z])\$/.test(native);
    if (profile.currency !== 'USD' && bareDollar) return format('code');
    return native;
  } catch {
    return `${profile.currency} ${Math.round(amount).toLocaleString()}`;
  }
}

/** Read the jurisdiction off a nonprofit row, honoring the coalesce chain. */
export function jurisdictionForOrg(
  org: { jurisdiction_code?: string | null; country?: string | null } | null | undefined,
): ClientJurisdictionProfile {
  return resolveJurisdiction(org?.jurisdiction_code ?? org?.country ?? null);
}
