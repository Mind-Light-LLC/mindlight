import { CONNECTORS } from '@config/integrations/catalog';

/**
 * Event Phil fires to LAUNCH a real connect flow inline (Phase 1a).
 * The nonprofit workspace mounts a listener (PhilConnectHost) that maps the
 * provider key to its real launcher - opening the PlaidLink modal, triggering
 * OAuth / API-key authentication, or opening the inline catalog intake modal
 * for export-and-drop tools - so Phil drives connection from its own surface.
 */
export const PHIL_LAUNCH_INTEGRATION_EVENT = 'phil-launch-integration';

/** Direct OAuth, Link, and API-key provider keys handled natively by useConnectLauncher. */
export type PhilKnownIntegrationProviderKey =
  | 'plaid'
  | 'quickbooks'
  | 'stripe'
  | 'salesforce'
  | 'littlegreenlight'
  | 'bloomerang'
  | 'donorperfect'
  | 'kindful'
  | 'neoncrm'
  | 'blackbaud'
  | 'financialedge'
  | 'hubspot'
  | 'donorbox'
  | 'ramp'
  | 'brex'
  | 'givebutter'
  | 'givebutter-crm'
  | 'zeffy'
  | 'submittable'
  | 'eventbrite'
  | 'mailerlite'
  | 'jotform'
  | 'monday';

/** Provider keys the PhilConnectHost launcher understands (all catalog tools except cloud drives). */
export type PhilIntegrationProviderKey = PhilKnownIntegrationProviderKey | (string & {});

/**
 * How a provider's connect actually behaves, so Phil's copy can be honest
 * about what is about to happen instead of saying "Connect" for materially
 * different experiences.
 */
type PhilConnectShape = 'redirect' | 'modal' | 'brokered';

const CONNECT_SHAPES: Readonly<Record<string, PhilConnectShape>> = {
  quickbooks: 'redirect',
  stripe: 'redirect',
  salesforce: 'redirect',
  blackbaud: 'redirect',
  financialedge: 'redirect',
  hubspot: 'redirect',
  plaid: 'modal',
  littlegreenlight: 'modal',
  bloomerang: 'modal',
  donorperfect: 'modal',
  kindful: 'modal',
  neoncrm: 'modal',
  donorbox: 'modal',
  ramp: 'modal',
  brex: 'modal',
  givebutter: 'modal',
  'givebutter-crm': 'modal',
  zeffy: 'modal',
  submittable: 'modal',
  eventbrite: 'modal',
  mailerlite: 'modal',
  jotform: 'modal',
  monday: 'modal',
};

const CONNECT_EXPECTATIONS: Record<PhilConnectShape, string> = {
  redirect:
    'This opens their consent screen in a new page. Approve it and you come straight back here.',
  modal: 'This opens right here, so you stay in the conversation.',
  brokered:
    'I hand this to our connector service, so there is no screen to approve. I will tell you the moment it reports back.',
};

export function connectShapeFor(key: PhilIntegrationProviderKey): PhilConnectShape {
  return CONNECT_SHAPES[key] ?? 'modal';
}

/** One line telling the user what the button is about to do. No surprises. */
export function connectExpectationFor(key: PhilIntegrationProviderKey): string {
  return CONNECT_EXPECTATIONS[connectShapeFor(key)];
}

export type PhilLaunchIntegrationDetail = {
  provider: PhilIntegrationProviderKey;
  /** Free-text label Phil showed the user, for toast / telemetry context. */
  label?: string | null;
  /** Set to true by the mounted launcher when it takes the event. */
  handled?: boolean;
};

const LAUNCHER_MATCHERS: ReadonlyArray<readonly [RegExp, PhilKnownIntegrationProviderKey]> = [
  [/quickbooks|^qb$|^qbo$/, 'quickbooks'],
  [/plaid|bank/, 'plaid'],
  [/stripe/, 'stripe'],
  [/salesforce|\bnpsp\b/, 'salesforce'],
  [/green light|littlegreenlight|little_green_light|\blgl\b/, 'littlegreenlight'],
  [/bloomerang/, 'bloomerang'],
  [/donorperfect|donor perfect|donor_perfect/, 'donorperfect'],
  [/kindful/, 'kindful'],
  [/neon/, 'neoncrm'],
  [/financial\s*edge|financial_edge|\bfenxt\b/, 'financialedge'],
  [/blackbaud|raiser'?s edge|raisers_edge/, 'blackbaud'],
  [/hubspot/, 'hubspot'],
  [/donorbox|donor box|donor_box/, 'donorbox'],
  [/\bramp\b/, 'ramp'],
  [/\bbrex\b/, 'brex'],
  [/givebutter[-_\s]crm/, 'givebutter-crm'],
  [/give\s*butter/, 'givebutter'],
  [/zeffy/, 'zeffy'],
  [/submittable/, 'submittable'],
  [/event\s*brite/, 'eventbrite'],
  [/mailer\s*lite|mailer_lite/, 'mailerlite'],
  [/jot\s*form/, 'jotform'],
  [/^monday(?:\.com)?$|\bmonday\.com\b/, 'monday'],
];

const SETTINGS_CLOUD_DRIVE_KEYS = new Set(['googledrive', 'sharepoint']);

const compactCatalogToken = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '');

const CATALOG_BRAND_ALIASES: Readonly<Record<string, string>> = {
  paybee: 'paybee',
  bidpal: 'onecause',
  simplyk: 'zeffy',
  sendinblue: 'brevo',
  guidestar: 'candid',
  'foundation directory': 'candid',
  foundationdirectory: 'candid',
  'aunt bertha': 'findhelp',
  auntbertha: 'findhelp',
  'bill.com': 'billcom',
  divvy: 'billspend',
  betterunite: 'betterunite',
};

const CATALOG_KEY_LOOKUP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [alias, target] of Object.entries(CATALOG_BRAND_ALIASES)) {
    map.set(alias, target);
    map.set(compactCatalogToken(alias), target);
  }
  for (const spec of CONNECTORS) {
    if (SETTINGS_CLOUD_DRIVE_KEYS.has(spec.key)) continue;
    const keyLower = spec.key.toLowerCase();
    const nameLower = spec.name.toLowerCase();
    map.set(keyLower, spec.key);
    map.set(compactCatalogToken(spec.key), spec.key);
    map.set(nameLower, spec.key);
    map.set(compactCatalogToken(spec.name), spec.key);
    if (nameLower.includes('/')) {
      for (const part of nameLower.split('/')) {
        const trimmed = part.trim();
        if (trimmed.length >= 4 && !map.has(trimmed)) {
          map.set(trimmed, spec.key);
          map.set(compactCatalogToken(trimmed), spec.key);
        }
      }
    }
  }
  return map;
})();

/**
 * Normalize cloud storage and productivity aliases into canonical catalog keys
 * (`googledrive`, `sharepoint`) before launcher lookup or Settings handoff.
 */
export function normalizeIntegrationProviderAlias(provider: string | null | undefined): string {
  const trimmed = (provider || '').trim();
  const lower = trimmed.toLowerCase();
  if (!lower) return '';
  if (/^(?:google|googledrive|google[\s_-]*drive|google[\s_-]*workspace)$/.test(lower)) {
    return 'googledrive';
  }
  if (
    /^(?:outlook|onedrive|one[\s_-]*drive|microsoft[\s_-]*365|office[\s_-]*365|m365|sharepoint|share[\s_-]*point)$/.test(
      lower,
    )
  ) {
    return 'sharepoint';
  }
  return trimmed;
}

/**
 * Map a human/provider label (e.g. "QuickBooks", "bank", "Keela", "PayBee") to
 * the launcher key PhilConnectHost understands. Returns null for Settings-backed
 * cloud drives (`googledrive`, `sharepoint`) and unknown non-catalog strings.
 */
export function resolveIntegrationLauncherKey(
  provider: string | null | undefined,
): PhilIntegrationProviderKey | null {
  const p = normalizeIntegrationProviderAlias(provider).toLowerCase();
  if (!p || SETTINGS_CLOUD_DRIVE_KEYS.has(p)) return null;
  for (const [pattern, key] of LAUNCHER_MATCHERS) {
    if (pattern.test(p)) return key;
  }
  const exact = CATALOG_KEY_LOOKUP.get(p) ?? CATALOG_KEY_LOOKUP.get(compactCatalogToken(p));
  return exact ?? null;
}

/**
 * Ask the mounted workspace to launch a provider's real connect flow inline.
 * Returns true ONLY when a launcher was mounted and took the event.
 */
export function dispatchIntegrationConnectLaunch(
  provider: string | null | undefined,
  label?: string | null,
): boolean {
  const key = resolveIntegrationLauncherKey(provider);
  if (!key) return false;
  const detail: PhilLaunchIntegrationDetail = {
    provider: key,
    label: label ?? null,
    handled: false,
  };
  window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, { detail }));
  return detail.handled === true;
}
