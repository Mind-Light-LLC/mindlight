/**
 * Connector authentication mode classification and explicit connect-intent
 * detection for Phil's connector setup cards (Edge / Deno).
 *
 * Pure module: no I/O, no `any`, no em dashes.
 */

export type ConnectorSetupAuthMode = 'oauth' | 'api_key' | 'browser_login';

export const VALID_CONNECTOR_AUTH_MODES: ReadonlySet<string> = new Set([
  'oauth',
  'api_key',
  'browser_login',
]);

const API_KEY_PROVIDER_KEYS: ReadonlySet<string> = new Set([
  'givebutter',
  'bloomerang',
  'donorperfect',
  'littlegreenlight',
  'neoncrm',
  'kindful',
  'blackbaud',
  'virtuous',
  'keela',
  'wildapricot',
  'salsa',
  'aplos',
  'donorbox',
  'brevo',
  'mailerlite',
  'monday',
  'smartsheet',
  'jotform',
  'typeform',
  'surveymonkey',
  'twilio',
  'fireflies',
  'sageintacct',
  'divvy',
  'adp',
  'paylocity',
  'wordpress',
  'squarespace',
]);

export function resolveConnectorAuthMode(
  providerKey: string,
  authKind: 'vault_credentials' | 'oauth' | 'plaid_link',
): ConnectorSetupAuthMode {
  if (authKind === 'oauth' || authKind === 'plaid_link') return 'oauth';
  const normalized = providerKey.trim().toLowerCase();
  if (API_KEY_PROVIDER_KEYS.has(normalized)) return 'api_key';
  return 'browser_login';
}

export function normalizeConnectorAuthMode(
  raw: unknown,
  fallback: ConnectorSetupAuthMode,
): ConnectorSetupAuthMode {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  return VALID_CONNECTOR_AUTH_MODES.has(trimmed) ? (trimmed as ConnectorSetupAuthMode) : fallback;
}

const EXPLICIT_CONNECT_VERB_RE =
  /\b(?:connect(?:\s+(?:me|us|our|my))?(?:\s+(?:to|with))?|link(?:\s+(?:me|us|our|my))?(?:\s+(?:to|with))?|hook\s+up(?:\s+(?:to|with))?|integrate(?:\s+(?:with|to))?|set\s+up)\b/i;

const MULTI_OR_UPLOAD_DISQUALIFIER_RE =
  /\b(?:upload(?:s|ing)?|import\s+(?:a|our|my)?\s*(?:csv|file|spreadsheet|document)|or\s+(?:google\s+drive|outlook|onedrive))\b/i;

/**
 * True when the user's message explicitly asks to connect a specific tool
 * (for example "can we connect to givebutter" or "connect quickbooks"), and is
 * not a general upload or multi-cloud capability question.
 */
export function isExplicitConnectorConnectQuestion(question: string): boolean {
  const cleaned = question.trim();
  if (!cleaned || cleaned.length > 220) return false;
  if (MULTI_OR_UPLOAD_DISQUALIFIER_RE.test(cleaned)) return false;
  return EXPLICIT_CONNECT_VERB_RE.test(cleaned);
}

export interface ConnectorStatusRowLike {
  provider?: unknown;
  connected?: unknown;
  status?: unknown;
  accountName?: unknown;
  account?: unknown;
  lastSyncAt?: unknown;
  lastSyncedAt?: unknown;
  lastSync?: unknown;
  schema_catalog?: unknown;
  schemaCatalog?: unknown;
  accountMetadata?: unknown;
}

export interface MatchedConnectorStatusRow {
  connected: boolean;
  status: string;
  accountName: string | null;
  lastSyncAt: string | null;
  schemaCatalog: unknown;
}

function readSchemaCatalog(row: ConnectorStatusRowLike): unknown {
  if (row.schema_catalog !== undefined && row.schema_catalog !== null) return row.schema_catalog;
  if (row.schemaCatalog !== undefined && row.schemaCatalog !== null) return row.schemaCatalog;
  if (row.accountMetadata && typeof row.accountMetadata === 'object') {
    const meta = row.accountMetadata as Record<string, unknown>;
    return meta.schema_catalog ?? meta.schemaCatalog ?? undefined;
  }
  return undefined;
}

export function findMatchingConnectorStatusRow(
  data: unknown,
  entry: { readonly providerKey: string; readonly aliases: readonly string[] },
): MatchedConnectorStatusRow {
  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  const rows: ConnectorStatusRowLike[] = [
    ...(Array.isArray(rec?.connections) ? (rec.connections as ConnectorStatusRowLike[]) : []),
    ...(Array.isArray(rec?.integrations) ? (rec.integrations as ConnectorStatusRowLike[]) : []),
  ];
  for (const row of rows) {
    const prov = typeof row?.provider === 'string' ? row.provider.trim().toLowerCase() : '';
    if (!prov) continue;
    const underscored = prov.replace(/-/g, '_');
    const compact = prov.replace(/[^a-z0-9]/g, '');
    if (
      prov === entry.providerKey ||
      underscored === entry.providerKey ||
      compact === entry.providerKey ||
      entry.aliases.includes(prov) ||
      entry.aliases.includes(underscored)
    ) {
      const accountName =
        typeof row.accountName === 'string'
          ? row.accountName
          : typeof row.account === 'string'
            ? row.account
            : null;
      const lastSyncAt =
        typeof row.lastSyncAt === 'string'
          ? row.lastSyncAt
          : typeof row.lastSyncedAt === 'string'
            ? row.lastSyncedAt
            : typeof row.lastSync === 'string'
              ? row.lastSync
              : null;
      const status =
        typeof row.status === 'string' && row.status.trim().length > 0
          ? row.status
          : row.connected === true
            ? 'connected'
            : 'disconnected';
      return {
        connected: row.connected === true,
        status,
        accountName,
        lastSyncAt,
        schemaCatalog: readSchemaCatalog(row),
      };
    }
  }
  return {
    connected: false,
    status: 'not_connected',
    accountName: null,
    lastSyncAt: null,
    schemaCatalog: undefined,
  };
}

export function connectorSyncSummaryFor(
  authKind: 'vault_credentials' | 'oauth' | 'plaid_link',
): string {
  if (authKind === 'oauth') return 'Read-only OAuth consent · nothing imports until you approve';
  if (authKind === 'plaid_link') {
    return 'Read-only bank connection · nothing imports until you approve';
  }
  return 'Opens a secure form';
}

export function parseVaultConnectUrlToDraftAction(
  answerText: string,
  validAuthKinds: ReadonlySet<string>,
  resolveFallback: (providerKey: string) => {
    readonly providerName: string;
    readonly domain: string;
    readonly authMode: ConnectorSetupAuthMode;
  },
): Record<string, unknown> | null {
  const urlMatch = answerText.match(
    /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*vaultConnect=([a-z0-9_-]+)[^\s)]*/i,
  );
  if (!urlMatch) return null;
  try {
    const parsed = new URL(urlMatch[0].replace(/[.,;!?]+$/, ''));
    const providerKey = parsed.searchParams.get('vaultConnect')?.trim().toLowerCase();
    if (!providerKey) return null;
    const entry = resolveFallback(providerKey);
    const providerName = parsed.searchParams.get('name')?.trim() || entry.providerName;
    const domain = parsed.searchParams.get('domain')?.trim().toLowerCase() || entry.domain;
    const authKind = parsed.searchParams.get('authKind')?.trim();
    const authMode = normalizeConnectorAuthMode(
      parsed.searchParams.get('authMode'),
      entry.authMode,
    );
    const destinationTab = parsed.searchParams.get('destinationTab')?.trim();
    const rawCustody = parsed.searchParams.get('custody')?.trim();
    const custody = rawCustody === 'mirrored' || rawCustody === 'adopted' ? rawCustody : undefined;
    return {
      kind: 'platform_vault_login',
      providerKey,
      providerName,
      domain,
      syncSummary: 'Opens a secure form',
      ...(authKind && validAuthKinds.has(authKind) ? { authKind } : {}),
      authMode,
      ...(destinationTab ? { destinationTab } : {}),
      ...(custody ? { custody } : {}),
    };
  } catch {
    return null;
  }
}
