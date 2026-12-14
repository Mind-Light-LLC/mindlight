/**
 * Phil's connector setup catalog & deterministic natural-language resolver.
 *
 * Maps all catalog connectors (plus unknown custom tools) to structured auth,
 * custody ('mirrored' vs 'adopted'), CSV fallback tab, and Mind Light deep links.
 * Pure. No I/O, no `any`, no em dashes.
 */

import {
  type ConnectorSetupAuthMode,
  normalizeConnectorAuthMode,
  resolveConnectorAuthMode,
} from '../../phil/connectorSetupAuth.ts';
import { RAW_CONNECTOR_SETUP_LINES } from './connectorSetupCatalogRows.ts';

export { type ConnectorSetupAuthMode, resolveConnectorAuthMode };

export type ConnectorSetupAuthKind = 'vault_credentials' | 'oauth' | 'plaid_link';
export type ConnectorCustodyMode = 'mirrored' | 'adopted';
export type ConnectorCsvImportTab =
  'grants' | 'financials' | 'donors' | 'programs' | 'events' | 'home';

export interface ConnectorCatalogEntry {
  readonly providerKey: string;
  readonly providerName: string;
  readonly domain: string;
  readonly authKind: ConnectorSetupAuthKind;
  readonly authMode: ConnectorSetupAuthMode;
  readonly defaultCustody: ConnectorCustodyMode;
  readonly csvImportTab: ConnectorCsvImportTab;
  readonly aliases: readonly string[];
}

const AUTH_SET: ReadonlySet<string> = new Set(['vault_credentials', 'oauth', 'plaid_link']);
const TAB_SET: ReadonlySet<string> = new Set([
  'grants',
  'financials',
  'donors',
  'programs',
  'events',
  'home',
]);

function parseCatalogLine(line: string): ConnectorCatalogEntry {
  const [providerKey, providerName, domain, authRaw, custodyRaw, tabRaw, aliasesPipe = ''] =
    line.split(';');
  const authKind: ConnectorSetupAuthKind = AUTH_SET.has(authRaw)
    ? (authRaw as ConnectorSetupAuthKind)
    : 'vault_credentials';
  const defaultCustody: ConnectorCustodyMode = custodyRaw === 'mirrored' ? 'mirrored' : 'adopted';
  const csvImportTab: ConnectorCsvImportTab = TAB_SET.has(tabRaw)
    ? (tabRaw as ConnectorCsvImportTab)
    : 'home';
  const parsed = aliasesPipe
    .split('|')
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a.length > 0);
  return {
    providerKey,
    providerName,
    domain,
    authKind,
    authMode: resolveConnectorAuthMode(providerKey, authKind),
    defaultCustody,
    csvImportTab,
    aliases: [...new Set([providerKey.toLowerCase(), ...parsed])],
  };
}

export const CONNECTOR_SETUP_CATALOG: readonly ConnectorCatalogEntry[] =
  RAW_CONNECTOR_SETUP_LINES.map(parseCatalogLine);

const SORTED_ALIAS_INDEX: ReadonlyArray<{ alias: string; entry: ConnectorCatalogEntry }> =
  CONNECTOR_SETUP_CATALOG.flatMap((entry) =>
    entry.aliases.filter((alias) => alias.length >= 3).map((alias) => ({ alias, entry })),
  ).sort((a, b) => b.alias.length - a.alias.length);

const LEADING_VERB_RE =
  /^(?:connect|sync|mirror|adopt|port|import|link|use|using|grant\s+access\s+to|give\s+(?:(?:me|phil)\s+)?access\s+to)\s+(?:(?:me|us|our|my|your)\s+)?(?:(?:to|with|from|in)\s+)?(?:(?:our|my|your)\s+)?/i;
const TRAILING_CONTEXT_RE =
  /\s+(?:for\s+[a-z0-9\s/&,-]+|donor\s+exports?|exports?|records?|data|account|portal|inbox|folders?|files?)$/i;

function matchExactCatalog(candidate: string): ConnectorCatalogEntry | null {
  const cleaned = candidate.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  const slug = cleaned.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const compact = cleaned.replace(/[^a-z0-9]+/g, '');
  for (const entry of CONNECTOR_SETUP_CATALOG) {
    if (
      entry.providerKey === cleaned ||
      entry.providerKey === slug ||
      entry.providerKey === compact ||
      entry.aliases.includes(cleaned) ||
      entry.aliases.includes(slug)
    ) {
      return entry;
    }
  }
  return null;
}

export function resolveConnectorCatalogEntry(rawProvider: string): ConnectorCatalogEntry {
  const initial = rawProvider.trim();
  const direct = matchExactCatalog(initial);
  if (direct) return direct;

  const verbStripped = initial.replace(LEADING_VERB_RE, '').trim();
  const afterVerb = matchExactCatalog(verbStripped);
  if (afterVerb) return afterVerb;

  const contextStripped = verbStripped.replace(TRAILING_CONTEXT_RE, '').trim();
  const afterContext = matchExactCatalog(contextStripped);
  if (afterContext) return afterContext;

  const target = verbStripped.length > 0 ? verbStripped : initial;
  const lowered = target.toLowerCase().replace(/\s+/g, ' ').trim();
  for (const { alias, entry } of SORTED_ALIAS_INDEX) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(lowered)) return entry;
  }

  const slug = lowered.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const safeKey = slug || 'external_platform';
  const title = target.slice(0, 48).replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  return {
    providerKey: safeKey,
    providerName: title || 'External Tool',
    domain: `${safeKey.replace(/_/g, '')}.com`,
    authKind: 'vault_credentials',
    authMode: resolveConnectorAuthMode(safeKey, 'vault_credentials'),
    defaultCustody: 'adopted',
    csvImportTab: 'home',
    aliases: [safeKey],
  };
}

/**
 * Find the first known catalog connector mentioned anywhere in free-form text
 * (returns null when no catalog connector alias appears).
 */
export function findExactCatalogConnectorInText(text: string): ConnectorCatalogEntry | null {
  const lowered = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!lowered) return null;
  for (const { alias, entry } of SORTED_ALIAS_INDEX) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(lowered)) return entry;
  }
  return null;
}

const ACCOUNTING_PROVIDER_KEYS: ReadonlySet<string> = new Set([
  'quickbooks',
  'xero',
  'netsuite',
  'sageintacct',
  'financialedge',
  'aplos',
]);

const GENERIC_ACCOUNTING_RE =
  /\b(?:accounting(?:\s+(?:software|system|books|platform))?|bookkeeping|books)\b/i;

/**
 * Find all distinct catalog connectors mentioned in text (ordered by first
 * appearance). Maps standalone "accounting" asks to QuickBooks when no other
 * accounting tool is named (e.g. "bank and accounting" -> [plaid, quickbooks]).
 */
export function findCatalogConnectorsInText(text: string): ConnectorCatalogEntry[] {
  const lowered = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!lowered) return [];
  const hits: Array<{ index: number; entry: ConnectorCatalogEntry }> = [];
  const seenKeys = new Set<string>();
  const matchedSpans: Array<[number, number]> = [];
  for (const { alias, entry } of SORTED_ALIAS_INDEX) {
    if (seenKeys.has(entry.providerKey)) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`(?:^|[^a-z0-9])(${escaped})(?:$|[^a-z0-9])`, 'i').exec(lowered);
    if (!m) continue;
    const start = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    const end = start + m[1].length;
    if (matchedSpans.some(([s, e]) => start < e && end > s)) continue;
    matchedSpans.push([start, end]);
    seenKeys.add(entry.providerKey);
    hits.push({ index: start, entry });
  }
  if (![...seenKeys].some((k) => ACCOUNTING_PROVIDER_KEYS.has(k))) {
    const acctMatch = GENERIC_ACCOUNTING_RE.exec(lowered);
    const qb = acctMatch ? matchExactCatalog('quickbooks') : null;
    if (acctMatch && qb && !seenKeys.has(qb.providerKey)) {
      hits.push({ index: acctMatch.index, entry: qb });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  return hits.map((h) => h.entry);
}

/** Concise Job -> Existing System connector map for Phil's system prompt. */
export const CONNECTOR_JOB_CAPABILITY_MAP = [
  { job: 'Finances', systems: 'QuickBooks Online or Plaid', providers: ['quickbooks', 'plaid'] },
  {
    job: 'Grants',
    systems: 'Submittable or Instrumentl',
    providers: ['submittable', 'instrumentl'],
  },
  {
    job: 'Donors',
    systems: 'Givebutter, Salesforce NPSP, or Bloomerang',
    providers: ['givebutter', 'salesforce', 'bloomerang'],
  },
  { job: 'Files & Email', systems: 'Google Drive, Gmail', providers: ['googledrive', 'google'] },
] as const;

export function buildJobToConnectorDirective(): string {
  return [
    'Job -> Existing System Connector Map (recommend by job, whichever tool they currently use):',
    '- Finances: QuickBooks Online (`quickbooks`) or Plaid (`plaid`).',
    '- Grants: Submittable (`submittable`) or Instrumentl (`instrumentl`).',
    '- Donors: Givebutter (`givebutter`), Salesforce NPSP (`salesforce`), or Bloomerang (`bloomerang`).',
    '- Files & Email: Google Drive (`googledrive`), Gmail (`google`).',
    '- Recommend naturally by job (for example, "for your finances, connect Plaid or QuickBooks, whichever you currently use"), and call `connect_integration` immediately for single-provider asks (`provider: "givebutter" | "quickbooks" | "submittable" | "google"`), login/sign-in asks ("help me log in to givebutter", "sign in to submittable"), show-me asks ("actually just show me quickbooks"), multi-provider or job-based asks ("bank and accounting" -> `providers: [{ provider: "plaid" }, { provider: "quickbooks" }]`), AND whenever the user asks about a data category (financials, donors, grants, files/email) and you find no live records on file yet (or only historical Form 990 figures) so the inline Connect card appears right then and there instead of waiting for a follow-up. Never refuse with "I cannot log you into external accounts" and never only call `navigate_user` when the user asks to log in to or show a connector.',
  ].join('\n');
}

export function normalizeCustodyMode(
  rawCustody: unknown,
  fallback: ConnectorCustodyMode,
): ConnectorCustodyMode {
  if (typeof rawCustody !== 'string') return fallback;
  const norm = rawCustody.trim().toLowerCase();
  if (norm === 'mirrored' || norm === 'mirror') return 'mirrored';
  if (norm === 'adopted' || norm === 'adopt' || norm === 'port' || norm === 'ported') {
    return 'adopted';
  }
  return fallback;
}

export function buildVaultConnectUrl(
  entry: ConnectorCatalogEntry,
  custody: ConnectorCustodyMode = entry.defaultCustody,
): string {
  const params = new URLSearchParams({
    vaultConnect: entry.providerKey,
    domain: entry.domain,
    name: entry.providerName,
    custody,
  });
  return `https://mindlight.studio/dashboard?${params.toString()}`;
}

export function buildConnectStackUrl(
  items: ReadonlyArray<{ providerKey: string; custody: ConnectorCustodyMode }>,
): string {
  const pairs = items
    .map((item) => {
      const safeKey = item.providerKey.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      return safeKey ? `${safeKey}:${item.custody}` : '';
    })
    .filter((pair) => pair.length > 0);
  return `https://mindlight.studio/dashboard?connectStack=${pairs.join(',')}`;
}

export interface ParsedConnectStackEntry {
  readonly providerKey: string;
  readonly providerName: string;
  readonly domain: string;
  readonly authKind: ConnectorSetupAuthKind;
  readonly authMode: ConnectorSetupAuthMode;
  readonly custody: ConnectorCustodyMode;
  readonly destinationTab: ConnectorCsvImportTab;
  readonly vaultConnectUrl: string;
}

export function parseConnectStackParam(rawParam: string): ParsedConnectStackEntry[] {
  let decoded = rawParam.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw value when percent decoding fails.
  }
  const seen = new Set<string>();
  const out: ParsedConnectStackEntry[] = [];
  for (const token of decoded.split(',')) {
    const clean = token.trim();
    if (!clean) continue;
    const colonIdx = clean.indexOf(':');
    const rawKey = (colonIdx === -1 ? clean : clean.slice(0, colonIdx)).trim();
    const rawCustody = colonIdx === -1 ? undefined : clean.slice(colonIdx + 1).trim();
    if (!rawKey) continue;
    const entry = resolveConnectorCatalogEntry(rawKey);
    if (seen.has(entry.providerKey)) continue;
    seen.add(entry.providerKey);
    const custody = normalizeCustodyMode(rawCustody, entry.defaultCustody);
    out.push({
      providerKey: entry.providerKey,
      providerName: entry.providerName,
      domain: entry.domain,
      authKind: entry.authKind,
      authMode: entry.authMode,
      custody,
      destinationTab: entry.csvImportTab,
      vaultConnectUrl: buildVaultConnectUrl(entry, custody),
    });
  }
  return out;
}

export function extractConnectStackDraftAction(text: string): Record<string, unknown> | null {
  const match = text.match(
    /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*connectStack=([^\s)&]+)[^\s)]*/i,
  );
  if (!match?.[1]) return null;
  const parsed = parseConnectStackParam(match[1].replace(/[.,;!?]+$/, ''));
  if (parsed.length === 0) return null;
  return {
    kind: 'platform_connector_stack',
    connectStackUrl: buildConnectStackUrl(parsed),
    stack: parsed,
  };
}

export function extractVaultLoginDraftAction(text: string): Record<string, unknown> | null {
  const match = text.match(
    /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*vaultConnect=([a-z0-9_-]+)[^\s)]*/i,
  );
  if (!match) return null;
  try {
    const u = new URL(match[0].replace(/[.,;!?]+$/, ''));
    const providerKey = u.searchParams.get('vaultConnect')?.trim().toLowerCase();
    if (!providerKey) return null;
    const entry = resolveConnectorCatalogEntry(providerKey);
    const providerName = u.searchParams.get('name')?.trim() || entry.providerName;
    const domain = u.searchParams.get('domain')?.trim().toLowerCase() || entry.domain;
    const rawCustody = u.searchParams.get('custody')?.trim();
    const custody = rawCustody === 'mirrored' || rawCustody === 'adopted' ? rawCustody : undefined;
    const authMode = normalizeConnectorAuthMode(u.searchParams.get('authMode'), entry.authMode);
    return {
      kind: 'platform_vault_login',
      providerKey,
      providerName,
      domain,
      syncSummary: 'Opens a secure form',
      authMode,
      ...(custody ? { custody } : {}),
    };
  } catch {
    return null;
  }
}

export function resolveConnectorHandoffDeepLink(
  draftAction: Readonly<Record<string, unknown>> | null | undefined,
  text: string,
): string | null {
  const stackInText = text.match(
    /https:\/\/mindlight\.studio\/dashboard\?[^\s)"'<>]*connectStack=[^\s)"'<>]*/i,
  );
  if (stackInText) return stackInText[0].replace(/[.,;!?]+$/, '');
  const vaultInText = text.match(
    /https:\/\/mindlight\.studio\/dashboard\?[^\s)"'<>]*vaultConnect=[^\s)"'<>]*/i,
  );
  if (vaultInText) return vaultInText[0].replace(/[.,;!?]+$/, '');

  if (draftAction?.kind === 'platform_connector_stack') {
    const stackUrl =
      typeof draftAction.connectStackUrl === 'string' ? draftAction.connectStackUrl.trim() : '';
    if (stackUrl.startsWith('https://mindlight.studio/dashboard?')) return stackUrl;
  }
  if (draftAction?.kind === 'platform_vault_login') {
    const rawKey =
      typeof draftAction.providerKey === 'string' ? draftAction.providerKey.trim() : '';
    if (rawKey) {
      const entry = resolveConnectorCatalogEntry(rawKey);
      const name =
        typeof draftAction.providerName === 'string' && draftAction.providerName.trim()
          ? draftAction.providerName.trim()
          : entry.providerName;
      const domain =
        typeof draftAction.domain === 'string' && draftAction.domain.trim()
          ? draftAction.domain.trim()
          : entry.domain;
      const custody = normalizeCustodyMode(draftAction.custody, entry.defaultCustody);
      return buildVaultConnectUrl(
        { ...entry, providerKey: rawKey.toLowerCase(), providerName: name, domain },
        custody,
      );
    }
  }
  return null;
}
