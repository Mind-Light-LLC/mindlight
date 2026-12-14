/**
 * Global ISO 3166-1 alpha-2 country picker options and jurisdiction resolution.
 *
 * The 19 profiled countries from `@lib/jurisdiction` lead the list in their
 * authoritative registry order (United States first), followed alphabetically by
 * every remaining ISO 3166-1 alpha-2 country named via `Intl.DisplayNames`.
 *
 * For countries without a dedicated profile in `jurisdictionManifest.generated`,
 * `resolveWorldJurisdiction` synthesizes a safe `ClientJurisdictionProfile` with
 * human-readable English country naming and optional-while-pending registration
 * terminology.
 */

import {
  JURISDICTIONS,
  isKnownJurisdiction,
  resolveJurisdiction,
  type ClientJurisdictionProfile,
} from '@lib/jurisdiction';

export interface WorldCountry {
  readonly code: string;
  readonly name: string;
}

export interface WorldCountrySelectOption {
  readonly label: string;
  readonly value: string;
}

const ISO_3166_ALPHA2_CODES: readonly string[] = [
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ',
  'BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR',
  'CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR',
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU',
  'ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ',
  'LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ',
  'MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF',
  'PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI',
  'SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR',
  'TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW',
].flatMap((row) => row.split(' '));

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function resolveRegionDisplayName(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return normalized || 'United States';
  try {
    const label = regionNames?.of(normalized)?.trim();
    if (label && label.toUpperCase() !== normalized && label !== 'Unknown Region') {
      return label;
    }
  } catch {
    // Fall back to the uppercase ISO-2 code if DisplayNames rejects it.
  }
  return normalized;
}

function buildWorldCountries(): readonly WorldCountry[] {
  const seen = new Set<string>();
  const leading: WorldCountry[] = [];

  for (const profile of JURISDICTIONS) {
    const code = profile.code.trim().toUpperCase();
    if (!seen.has(code)) {
      seen.add(code);
      leading.push({ code, name: profile.name });
    }
  }

  const remaining: WorldCountry[] = [];
  for (const rawCode of ISO_3166_ALPHA2_CODES) {
    const code = rawCode.trim().toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    remaining.push({ code, name: resolveRegionDisplayName(code) });
  }

  remaining.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return Object.freeze([...leading, ...remaining]);
}

export const WORLD_COUNTRIES: readonly WorldCountry[] = buildWorldCountries();

const COUNTRY_NAME_BY_CODE: ReadonlyMap<string, string> = new Map(
  WORLD_COUNTRIES.map((entry) => [entry.code, entry.name]),
);

export const WORLD_COUNTRY_OPTIONS: readonly WorldCountrySelectOption[] = Object.freeze(
  WORLD_COUNTRIES.map((entry) => ({ label: entry.name, value: entry.code })),
);

export function countryNameForCode(code: string | null | undefined): string {
  const normalized = (code ?? '').trim().toUpperCase();
  if (!normalized) return 'United States';
  return COUNTRY_NAME_BY_CODE.get(normalized) ?? resolveRegionDisplayName(normalized);
}

/**
 * Resolve any ISO 3166-1 alpha-2 country code to a `ClientJurisdictionProfile`.
 * Delegates directly to `resolveJurisdiction` for the 19 profiled jurisdictions
 * (and empty input -> US), and synthesizes a human-named profile for every other
 * country in the world.
 */
export function resolveWorldJurisdiction(
  code: string | null | undefined,
): ClientJurisdictionProfile {
  const normalized = (code ?? '').trim().toUpperCase();
  if (normalized.length === 0 || isKnownJurisdiction(normalized)) {
    return resolveJurisdiction(normalized);
  }
  const base = resolveJurisdiction(normalized);
  return {
    ...base,
    code: normalized,
    name: countryNameForCode(normalized),
    identityLabel: 'Registration or tax ID (optional if pending)',
    identityShortLabel: 'Registration No.',
    identityMask: null,
    identityPattern: '^[A-Z0-9./ -]{3,40}$',
    identityHelpText:
      'Enter your national charity or registration number if issued, or leave blank while pending.',
    identityAuthority: 'National registration authority',
    registryWired: false,
  };
}
