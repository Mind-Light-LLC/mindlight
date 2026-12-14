type StagedVaultAuthKind = 'vault_credentials' | 'oauth' | 'plaid_link';
export type StagedConnectorAuthMode = 'oauth' | 'api_key' | 'browser_login';
type StagedVaultDestinationTab =
  'grants' | 'financials' | 'donors' | 'programs' | 'events' | 'home';
export type StagedConnectorCustody = 'mirrored' | 'adopted';

export interface StagedConnectorStackItem {
  providerKey: string;
  providerName: string;
  domain: string;
  custody: StagedConnectorCustody;
  authMode?: StagedConnectorAuthMode;
}

export interface StagedConnectorStackAction {
  kind: 'platform_connector_stack';
  items: StagedConnectorStackItem[];
  syncSummary: string | null;
}

export interface StagedVaultLoginAction {
  kind: 'platform_vault_login';
  providerKey: string;
  providerName: string;
  domain: string;
  syncSummary: string | null;
  authKind?: StagedVaultAuthKind;
  authMode?: StagedConnectorAuthMode;
  destinationTab?: StagedVaultDestinationTab;
  custody?: StagedConnectorCustody;
  stackItems?: StagedConnectorStackItem[];
}

export const PHIL_LAUNCH_VAULT_LOGIN_EVENT = 'phil-launch-vault-login';

export interface PhilLaunchVaultLoginDetail {
  providerKey: string;
  providerName: string;
  domain: string;
  syncSummary?: string | null;
  initialView?: 'login' | 'computer';
  custody?: StagedConnectorCustody;
  stackItems?: StagedConnectorStackItem[];
  handled?: boolean;
}

const VAULT_SLUG_ALIASES: Readonly<Record<string, string>> = Object.fromEntries(
  'little_green_light:littlegreenlight,lgl:littlegreenlight,neon_crm:neoncrm,neon:neoncrm,donor_perfect:donorperfect,donor_box:donorbox,financial_edge:financialedge,fenxt:financialedge,raisers_edge:blackbaud,monday_com:monday,monday.com:monday,qbo:quickbooks,qb:quickbooks,npsp:salesforce,google_workspace:google,mailer_lite:mailerlite,jot_form:jotform,event_brite:eventbrite'
    .split(',')
    .map((pair) => pair.split(':') as [string, string]),
);

const STACK_KNOWN_META: Readonly<Record<string, readonly [string, string]>> = Object.fromEntries(
  'quickbooks|QuickBooks|qbo.intuit.com;monday|Monday.com|monday.com;littlegreenlight|Little Green Light|littlegreenlight.com;bloomerang|Bloomerang|bloomerang.co;donorperfect|DonorPerfect|donorperfect.com;neoncrm|Neon CRM|neoncrm.com;hubspot|HubSpot|hubspot.com;givebutter|Givebutter|givebutter.com;givebutter-crm|Givebutter|givebutter.com;donorbox|Donorbox|donorbox.org;apricot|Apricot|apricot.socialsolutions.com;paypal|PayPal|paypal.com;square|Square|squareup.com;netsuite|NetSuite|netsuite.com;financialedge|Financial Edge|blackbaud.com;adp|ADP|workforcenow.adp.com;googledrive|Google Drive|drive.google.com;outlook|Outlook / OneDrive|outlook.office.com;onedrive|OneDrive|onedrive.live.com;sharepoint|Outlook / OneDrive|sharepoint.com;instrumentl|Instrumentl|instrumentl.com'
    .split(';')
    .map((row) => {
      const [k, name, dom] = row.split('|');
      return [k, [name, dom] as const];
    }),
);
const MIRROR_DEFAULT_SET: ReadonlySet<string> = new Set(
  'quickbooks,plaid,stripe,ramp,brex,financialedge,xero,netsuite,adp,gusto,square,paypal'.split(
    ',',
  ),
);

const SAFE_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}$/i;
const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const VAULT_URL_RE = /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*vaultConnect=[^\s)]+/i;
const CONNECT_STACK_URL_RE =
  /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*connectStack=[^\s)]+/i;
const VAULT_AUTH_SET: ReadonlySet<string> = new Set(['vault_credentials', 'oauth', 'plaid_link']);
const VAULT_TAB_SET: ReadonlySet<string> = new Set(
  'grants,financials,donors,programs,events,home'.split(','),
);

function asRec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}
function nonEmpty(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v : null;
}

export function resolveVaultConnectorSlug(providerKey: string): string {
  const key = providerKey.trim().toLowerCase();
  return VAULT_SLUG_ALIASES[key] ?? key;
}

function parseCustody(raw: unknown): StagedConnectorCustody | undefined {
  const v = nonEmpty(raw)?.trim().toLowerCase();
  return v === 'mirrored' || v === 'adopted' ? v : undefined;
}

function parseAuthMode(raw: unknown): StagedConnectorAuthMode | undefined {
  const v = nonEmpty(raw)?.trim().toLowerCase();
  return v === 'oauth' || v === 'api_key' || v === 'browser_login' ? v : undefined;
}

function stackItemDefaults(slug: string): readonly [string, string] {
  const known = STACK_KNOWN_META[slug];
  if (known) return known;
  const label = slug.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const host = slug.replace(/[^a-z0-9-]/g, '') || 'provider';
  return [label, `${host}.com`];
}

export function parseConnectStackParam(
  rawParam: string | null | undefined,
): StagedConnectorStackItem[] {
  if (!rawParam || !rawParam.trim()) return [];
  const seen = new Set<string>();
  const out: StagedConnectorStackItem[] = [];
  for (const part of rawParam.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [rawKey, rawCustody, extra] = trimmed.split(':');
    if (extra !== undefined) continue;
    const slug = resolveVaultConnectorSlug(rawKey ?? '');
    if (!slug || !SAFE_SLUG.test(slug) || seen.has(slug)) continue;
    let custody: StagedConnectorCustody = MIRROR_DEFAULT_SET.has(slug) ? 'mirrored' : 'adopted';
    if (rawCustody !== undefined && rawCustody.trim() !== '') {
      const explicit = parseCustody(rawCustody);
      if (!explicit) continue;
      custody = explicit;
    }
    const [providerName, domain] = stackItemDefaults(slug);
    if (!SAFE_DOMAIN.test(domain)) continue;
    seen.add(slug);
    out.push({ providerKey: slug, providerName, domain, custody });
  }
  return out;
}

function parseDraftStackItems(raw: unknown): StagedConnectorStackItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: StagedConnectorStackItem[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const slug = resolveVaultConnectorSlug(entry);
      if (!slug || !SAFE_SLUG.test(slug) || seen.has(slug)) continue;
      const custody: StagedConnectorCustody = MIRROR_DEFAULT_SET.has(slug) ? 'mirrored' : 'adopted';
      const [providerName, domain] = stackItemDefaults(slug);
      if (!SAFE_DOMAIN.test(domain)) continue;
      seen.add(slug);
      out.push({ providerKey: slug, providerName, domain, custody });
      continue;
    }
    const rec = asRec(entry);
    if (!rec) continue;
    const rawKey =
      nonEmpty(rec.providerKey) ??
      nonEmpty(rec.provider) ??
      nonEmpty(rec.slug) ??
      nonEmpty(rec.key) ??
      '';
    const slug = resolveVaultConnectorSlug(rawKey);
    if (!slug || !SAFE_SLUG.test(slug) || seen.has(slug)) continue;
    if (rec.custody !== undefined && rec.custody !== null && !parseCustody(rec.custody)) continue;
    const custody =
      parseCustody(rec.custody) ?? (MIRROR_DEFAULT_SET.has(slug) ? 'mirrored' : 'adopted');
    const [defName, defDomain] = stackItemDefaults(slug);
    const providerName = nonEmpty(rec.providerName) ?? nonEmpty(rec.name) ?? defName;
    const domain = (nonEmpty(rec.domain) ?? defDomain).toLowerCase();
    if (!SAFE_DOMAIN.test(domain)) continue;
    const authMode = parseAuthMode(rec.authMode);
    seen.add(slug);
    out.push({
      providerKey: slug,
      providerName,
      domain,
      custody,
      ...(authMode ? { authMode } : {}),
    });
  }
  return out;
}

export function parseStagedConnectorStack(draftAction: unknown): StagedConnectorStackAction | null {
  const d = asRec(draftAction);
  if (!d || d.kind !== 'platform_connector_stack') return null;
  const rawList = d.stack ?? d.stackItems ?? d.providers ?? d.items ?? d.connectors;
  let items = parseDraftStackItems(rawList);
  if (items.length === 0 && typeof d.connectStackUrl === 'string') {
    try {
      const url = new URL(d.connectStackUrl);
      items = parseConnectStackParam(url.searchParams.get('connectStack'));
    } catch {
      items = [];
    }
  }
  if (items.length === 0) return null;
  return {
    kind: 'platform_connector_stack',
    items,
    syncSummary: nonEmpty(d.syncSummary),
  };
}

function pickVaultExtras(
  rawAuth: unknown,
  rawTab: unknown,
  rawCustody?: unknown,
  rawAuthMode?: unknown,
): Pick<StagedVaultLoginAction, 'authKind' | 'authMode' | 'destinationTab' | 'custody'> {
  const auth = nonEmpty(rawAuth)?.trim();
  const authMode = parseAuthMode(rawAuthMode);
  const tab = nonEmpty(rawTab)?.trim();
  const custody = parseCustody(rawCustody);
  return {
    ...(auth && VAULT_AUTH_SET.has(auth) ? { authKind: auth as StagedVaultAuthKind } : {}),
    ...(authMode ? { authMode } : {}),
    ...(tab && VAULT_TAB_SET.has(tab) ? { destinationTab: tab as StagedVaultDestinationTab } : {}),
    ...(custody ? { custody } : {}),
  };
}

export function parseStagedVaultLogin(
  draftAction: unknown,
  fallbackText?: string | null,
): StagedVaultLoginAction | null {
  const d = asRec(draftAction);
  if (d?.kind === 'platform_vault_login' || d?.kind === 'platform_connect_stack') {
    const stackItems = parseDraftStackItems(d.stackItems);
    if (stackItems.length > 0) {
      const first = stackItems[0];
      const providerKey = nonEmpty(d.providerKey)?.toLowerCase() ?? first.providerKey;
      const providerName = nonEmpty(d.providerName) ?? first.providerName;
      const domain = (nonEmpty(d.domain) ?? first.domain).toLowerCase();
      if (!SAFE_DOMAIN.test(domain)) return null;
      return {
        kind: 'platform_vault_login',
        providerKey,
        providerName,
        domain,
        syncSummary: nonEmpty(d.syncSummary),
        ...pickVaultExtras(
          d.authKind,
          d.destinationTab ?? d.csvImportTab,
          d.custody ?? first.custody,
          d.authMode ?? first.authMode,
        ),
        stackItems,
      };
    }
    if (d.kind === 'platform_connect_stack') return null;
    const providerKey = nonEmpty(d.providerKey)?.toLowerCase() ?? '';
    const providerName = nonEmpty(d.providerName) ?? '';
    const domain = nonEmpty(d.domain)?.toLowerCase() ?? '';
    if (providerKey && providerName && domain && SAFE_DOMAIN.test(domain)) {
      return {
        kind: 'platform_vault_login',
        providerKey,
        providerName,
        domain,
        syncSummary: nonEmpty(d.syncSummary),
        ...pickVaultExtras(d.authKind, d.destinationTab ?? d.csvImportTab, d.custody, d.authMode),
      };
    }
    return null;
  }
  const stackMatch =
    typeof fallbackText === 'string' ? fallbackText.match(CONNECT_STACK_URL_RE) : null;
  if (stackMatch) {
    try {
      const su = new URL(stackMatch[0].replace(/[.,;!?]+$/, ''));
      const stackItems = parseConnectStackParam(su.searchParams.get('connectStack'));
      if (stackItems.length > 0) {
        const first = stackItems[0];
        return {
          kind: 'platform_vault_login',
          providerKey: first.providerKey,
          providerName: first.providerName,
          domain: first.domain,
          syncSummary: null,
          custody: first.custody,
          stackItems,
        };
      }
    } catch {
      return null;
    }
  }
  const m = typeof fallbackText === 'string' ? fallbackText.match(VAULT_URL_RE) : null;
  if (!m) return null;
  try {
    const u = new URL(m[0].replace(/[.,;!?]+$/, ''));
    const providerKey = u.searchParams.get('vaultConnect')?.trim().toLowerCase() ?? '';
    const providerName = u.searchParams.get('name')?.trim() || providerKey;
    const domain = (u.searchParams.get('domain')?.trim() || `${providerKey}.com`).toLowerCase();
    return providerKey && SAFE_DOMAIN.test(domain)
      ? {
          kind: 'platform_vault_login',
          providerKey,
          providerName,
          domain,
          syncSummary: null,
          ...pickVaultExtras(
            u.searchParams.get('authKind'),
            u.searchParams.get('destinationTab') ?? u.searchParams.get('tab'),
            u.searchParams.get('custody'),
            u.searchParams.get('authMode'),
          ),
        }
      : null;
  } catch {
    return null;
  }
}
