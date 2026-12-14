/**
 * Plain-language jurisdiction name resolution and `FigureModel` builder for
 * `where-you-operate` and `WhereYouOperateWorkbench`. Zero raw codes (`US-FED`, `US-CA`,
 * `GB-ENG`) reach user-facing labels. Pure.
 */
import { isKnownJurisdiction, resolveJurisdiction } from '@lib/jurisdiction';
import { clientPackChain } from '@lib/jurisdiction/packs';
import { US_STATE_OPTIONS, stateCodeFor } from '@lib/usStates';
import { WORLD_COUNTRIES } from '@lib/worldCountries';
import type { FigureModel, StencilView } from '@features/widgets';

export interface JurisdictionSummary {
  headline: string;
  pill: string;
  ok: boolean;
  rows: readonly (readonly [string, string])[];
  detail: string;
}

export interface ResolvedJurisdiction {
  summary: JurisdictionSummary;
  count: number;
  hasOverlay: boolean;
  summaryLine: string;
}

const US_STATE_NAME_BY_CODE = new Map<string, string>(
  US_STATE_OPTIONS.map((option) => [option.value, option.label]),
);

const ISO_COUNTRY_NAME_BY_CODE = new Map<string, string>(
  WORLD_COUNTRIES.map((entry) => [entry.code, entry.name]),
);

const SUBDIVISION_ENTRIES: readonly (readonly [string, string])[] = (
  'GB-ENG:England|GB-SCT:Scotland|GB-WLS:Wales|GB-NIR:Northern Ireland|' +
  'CA-AB:Alberta|CA-BC:British Columbia|CA-MB:Manitoba|CA-NB:New Brunswick|' +
  'CA-NL:Newfoundland and Labrador|CA-NS:Nova Scotia|CA-NT:Northwest Territories|' +
  'CA-NU:Nunavut|CA-ON:Ontario|CA-PE:Prince Edward Island|CA-QC:Quebec|' +
  'CA-SK:Saskatchewan|CA-YT:Yukon|AU-ACT:Australian Capital Territory|' +
  'AU-NSW:New South Wales|AU-NT:Northern Territory|AU-QLD:Queensland|' +
  'AU-SA:South Australia|AU-TAS:Tasmania|AU-VIC:Victoria|AU-WA:Western Australia'
)
  .split('|')
  .map((pair) => {
    const sep = pair.indexOf(':');
    return [pair.slice(0, sep), pair.slice(sep + 1)] as const;
  });

const SUBDIVISION_NAMES = new Map<string, string>(SUBDIVISION_ENTRIES);
const SUBDIVISION_NAME_BY_LOWER = new Map<string, string>(
  SUBDIVISION_ENTRIES.map(([, name]) => [name.toLowerCase(), name]),
);

const NON_LOCATION_PLACEHOLDERS = new Set(
  [
    'none null nil nan n/a na n.a. unknown undefined tbd tba unset unrecorded',
    'empty missing pending error invalid default true false void redacted anonymous other',
  ]
    .join(' ')
    .split(' ')
    .concat(['not recorded', 'not applicable', 'not set', 'not provided']),
);

const PLACE_CONNECTORS = new Set(
  'of and the de du des la le les da do dos das del di en sur sous am im au aux et'.split(' '),
);

const PROPER_WORD_RE =
  /^(?:\p{Lu}\p{Ll}+(?:'\p{Ll}+|\.)?|\p{Lu}'\p{Lu}\p{Ll}+|[dlDL]'\p{Lu}\p{Ll}+)$/u;

function readField(nonprofit: Record<string, unknown> | null | undefined, key: string): string {
  const value = nonprofit?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  const lower = value.trim().toLowerCase();
  return !lower || NON_LOCATION_PLACEHOLDERS.has(lower) || /^[-\u2013\u2014]+$/.test(lower);
}

function resolveCountryName(countryCode: string): string | null {
  if (!/^[A-Z]{2}$/.test(countryCode)) return null;
  if (countryCode === 'US') {
    const pack = clientPackChain({ jurisdictionCode: 'US', state: null })[0];
    return pack?.name ?? 'United States (federal)';
  }
  if (isKnownJurisdiction(countryCode)) {
    return resolveJurisdiction(countryCode).name;
  }
  const isoName = ISO_COUNTRY_NAME_BY_CODE.get(countryCode);
  return isoName && isoName !== countryCode ? isoName : null;
}

function isValidHumanPlaceName(value: string): boolean {
  const normalized = value.trim().replace(/\u2019/g, "'");
  if (normalized.length < 4 || normalized.length > 64 || isPlaceholder(normalized)) return false;
  if (!/^[\p{L}\s.'-]+$/u.test(normalized)) return false;
  if (!/^\p{L}/u.test(normalized) || !/\p{L}$/u.test(normalized)) return false;
  if (/([.'-])\1/.test(normalized) || /\s{2}/.test(normalized) || /\.(?!\s)/.test(normalized)) {
    return false;
  }
  return normalized
    .split(/[\s-]+/)
    .every((token, idx) =>
      idx > 0 && PLACE_CONNECTORS.has(token) ? true : PROPER_WORD_RE.test(token),
    );
}

function resolveUsStateName(subCode: string, subRaw: string): string | null {
  const packOverlay = clientPackChain({ jurisdictionCode: 'US', state: subCode })[1];
  if (packOverlay) return packOverlay.name;
  const usCode = stateCodeFor(subRaw);
  return usCode ? (US_STATE_NAME_BY_CODE.get(usCode) ?? null) : null;
}

function resolveSubdivisionName(
  countryCode: string,
  rawState: string,
  hasKnownCountry: boolean,
): string | null {
  const trimmed = rawState.trim();
  if (isPlaceholder(trimmed)) return null;
  // Positive character gate: reject ':', '_', '/', '=', '@', brackets, etc. upfront.
  if (!/^[\p{L}\p{N}\s.'\u2019-]+$/u.test(trimmed)) return null;

  const isoPrefixMatch = /^([A-Za-z]{2})-([\p{L}\p{N}\s.'\u2019-]+)$/u.exec(trimmed);
  if (isoPrefixMatch) {
    const prefixCountry = isoPrefixMatch[1].toUpperCase();
    const prefixRawSub = isoPrefixMatch[2].trim();
    const prefixSub = prefixRawSub.toUpperCase();
    if (!resolveCountryName(prefixCountry) || isPlaceholder(prefixRawSub)) return null;

    const packOverlay = clientPackChain({
      jurisdictionCode: prefixCountry,
      state: prefixSub,
    })[1];
    if (packOverlay) return packOverlay.name;

    if (prefixCountry === 'US') return resolveUsStateName(prefixSub, prefixRawSub);

    const direct = SUBDIVISION_NAMES.get(`${prefixCountry}-${prefixSub}`);
    if (direct) return direct;
    const prefixLower = prefixRawSub.toLowerCase();
    return (
      SUBDIVISION_ENTRIES.find(
        ([code, name]) =>
          code.startsWith(`${prefixCountry}-`) && name.toLowerCase() === prefixLower,
      )?.[1] ?? null
    );
  }

  if (/\d/.test(trimmed)) return null;
  const upper = trimmed.toUpperCase();

  if (countryCode === 'US' || !hasKnownCountry) {
    const usName = resolveUsStateName(upper, trimmed);
    if (usName) return usName;
  } else {
    const packOverlay = clientPackChain({ jurisdictionCode: countryCode, state: upper })[1];
    if (packOverlay) return packOverlay.name;
    const mapped = SUBDIVISION_NAMES.get(`${countryCode}-${upper}`);
    if (mapped) return mapped;
  }

  const knownSubdivision = SUBDIVISION_NAME_BY_LOWER.get(trimmed.toLowerCase());
  if (knownSubdivision) return knownSubdivision;

  return isValidHumanPlaceName(trimmed) ? trimmed : null;
}

export function resolveJurisdictionSummary(
  nonprofit: Record<string, unknown> | null | undefined,
): ResolvedJurisdiction {
  const country = readField(nonprofit, 'jurisdiction_code').toUpperCase();
  const rawState = readField(nonprofit, 'state');
  const countryName = resolveCountryName(country);
  const stateName = resolveSubdivisionName(country, rawState, Boolean(countryName));

  if (country === 'US' && countryName && stateName) {
    return {
      count: 2,
      hasOverlay: true,
      summaryLine: 'Federal and state rules active.',
      summary: {
        headline: `${countryName} and ${stateName}`,
        pill: 'Federal + state',
        ok: true,
        rows: [
          ['Federal rules', countryName],
          ['State overlay', stateName],
        ],
        detail: `${countryName} and ${stateName} rules bind Phil on every turn.`,
      },
    };
  }

  if (country === 'US' && countryName) {
    return {
      count: 1,
      hasOverlay: false,
      summaryLine: 'Federal rules active; state unrecorded.',
      summary: {
        headline: countryName,
        pill: 'State unrecorded',
        ok: false,
        rows: [
          ['Federal rules', countryName],
          ['State overlay', 'Unrecorded'],
        ],
        detail: 'Federal rules apply. Add your operating state so state rules can bind.',
      },
    };
  }

  if (countryName) {
    return {
      count: stateName ? 2 : 1,
      hasOverlay: Boolean(stateName),
      summaryLine: stateName
        ? 'Country and regional jurisdiction set.'
        : 'Country jurisdiction set.',
      summary: {
        headline: stateName ? `${countryName} and ${stateName}` : countryName,
        pill: 'Jurisdiction set',
        ok: true,
        rows: [
          ['Country', countryName],
          ['Subdivision', stateName ?? 'Unrecorded'],
        ],
        detail: 'Open to inspect whether a rule pack covers this jurisdiction.',
      },
    };
  }

  if (stateName) {
    return {
      count: 1,
      hasOverlay: false,
      summaryLine: 'State recorded; country unrecorded.',
      summary: {
        headline: stateName,
        pill: 'Country unrecorded',
        ok: false,
        rows: [
          ['Federal rules', 'Unrecorded'],
          ['State overlay', stateName],
        ],
        detail: 'State is recorded. Add your country so federal rules can bind.',
      },
    };
  }

  if (country && !isPlaceholder(country)) {
    return {
      count: 0,
      hasOverlay: false,
      summaryLine: 'Jurisdiction is unrecognized.',
      summary: {
        headline: 'Unrecognized jurisdiction',
        pill: 'Unrecognized jurisdiction',
        ok: false,
        rows: [
          ['Country', 'Unrecognized jurisdiction'],
          ['Subdivision', 'Unrecorded'],
        ],
        detail: 'Country code is unrecognized, so Phil abstains from stating legal rules.',
      },
    };
  }

  return {
    count: 0,
    hasOverlay: false,
    summaryLine: 'Country and state are unrecorded.',
    summary: {
      headline: 'Unrecorded',
      pill: 'Needs jurisdiction',
      ok: false,
      rows: [
        ['Federal rules', 'Unrecorded'],
        ['State overlay', 'Unrecorded'],
      ],
      detail: 'Country and state are unrecorded, so Phil abstains from stating legal rules.',
    },
  };
}

export function formatJurisdictionSummary(
  nonprofit: Record<string, unknown> | null | undefined,
): JurisdictionSummary {
  return resolveJurisdictionSummary(nonprofit).summary;
}

export function hasJurisdictionOverlay(
  nonprofit: Record<string, unknown> | null | undefined,
): boolean {
  return resolveJurisdictionSummary(nonprofit).hasOverlay;
}

export function formatJurisdictionChain(
  nonprofit: Record<string, unknown> | null | undefined,
): string {
  const resolved = resolveJurisdictionSummary(nonprofit);
  if (resolved.summary.pill === 'Unrecognized jurisdiction') return 'Unrecognized jurisdiction';
  return resolved.count === 0 ? 'Unrecorded jurisdiction' : resolved.summary.headline;
}

export function whereYouOperateFigureModel(
  nonprofit: Record<string, unknown> | null | undefined,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const resolved = resolveJurisdictionSummary(nonprofit);
  const { count, summary, summaryLine } = resolved;
  const unit = count === 1 ? 'jurisdiction' : 'jurisdictions';
  const tone = summary.ok ? 'ok' : 'warn';

  let line = summary.headline;
  if (view.visibility === 'summary') {
    line = summaryLine;
  } else if (summary.pill === 'Unrecognized jurisdiction') {
    line = 'Jurisdiction code is unrecognized. Update your country.';
  } else if (count === 0) {
    line = 'Country and state are unrecorded.';
  } else if (summary.pill === 'State unrecorded') {
    line = `${summary.headline}. Add your operating state.`;
  } else if (summary.pill === 'Country unrecorded') {
    line = `${summary.headline}. Add your country so federal rules can bind.`;
  }

  return {
    value: {
      display: String(count),
      unit,
      ...(count === 0 ? { zero: true } : {}),
    },
    status: { label: summary.pill, tone },
    line,
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Review jurisdiction' } }),
  };
}
