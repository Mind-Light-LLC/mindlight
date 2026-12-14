/**
 * Integration status: can Phil tell you whether your books, bank, payments or CRM
 * are actually connected.
 *
 * WHY. Phil had no integration surface at all. Asked "why don't you know our
 * finances", he could only decline, because the connection state lives in five
 * per-provider tables he had never been given a verb for. Meanwhile the client
 * already ships a finished in-chat connect card (`PhilIntegrationConnectCard`),
 * which renders on `actionType === 'integration-login'`, a value nothing in the
 * codebase produces. This capability is the read half: it does not connect
 * anything, it lets Phil say what IS connected, which is the honest prerequisite
 * for ever proposing a connection.
 *
 * SECURITY, and it is the point of this file. All five tables store live OAuth
 * tokens and API keys in the same row as the status: `access_token`,
 * `refresh_token`, `api_key`. A `select *` here would hand credentials to a model
 * loop. Every select below names its columns, and no token column appears in any
 * of them. Attested at `.claude/plans/2026-08-05-phil-integration-status/`.
 *
 * THE PROVIDERS DISAGREE WITH EACH OTHER, so this maps rather than assumes:
 *   - connected:  qb / sf / lgl use `is_active`; plaid uses `status` (no
 *                 `is_active` column exists); google_workspace has neither and is
 *                 connected when `connected_at` is set.
 *   - last sync:  qb / sf / lgl `last_synced_at`; plaid `last_sync_at`;
 *                 google_workspace `last_used_at`.
 * A shared predicate would have reported Plaid disconnected forever.
 *
 * `integration_connectors` stores unified OAuth and spec-driven connectors
 * (Stripe, Bloomerang, DonorPerfect, Kindful, Neon CRM, Givebutter, Zeffy,
 * Submittable, Ramp, Brex, Donorbox, Eventbrite, MailerLite, Jotform, and
 * migrated rows), while encrypted credentials live in a separate
 * service-role-only vault table that this module NEVER touches. Both
 * `integration_connectors` and the five legacy per-provider tables are read
 * with explicit non-secret column lists and merged per canonical provider.
 *
 * No `any`. No em dashes.
 */

import { canonicalProvider } from './connectorConnections.ts';
import type { Capability, CapabilityContext, CapabilityHandler } from './types.ts';

/** Bound on provider-authored error text. It is useful ("token expired") and not ours. */
const MAX_ERROR_CHARS = 160;

/** Bound on unified connector rows read per organization. */
const MAX_UNIFIED_CONNECTOR_ROWS = 50;

/**
 * Explicit non-secret select list for `integration_connectors`.
 * Never select `*`, jsonb metadata/cursors, or encrypted secret tables.
 */
export const INTEGRATION_CONNECTORS_STATUS_COLUMNS =
  'nonprofit_id, provider, status, auth_type, is_enabled, last_synced_at, error_message';

const UNIFIED_LIVE_STATUSES: ReadonlySet<string> = new Set(['connected', 'syncing', 'degraded']);

const CONTINUOUS_SYNC_NOTE =
  'Connected tools sync automatically into Mind Light local Postgres tables every 15 minutes. ' +
  'Phil reads only local synced rows and never calls external provider APIs or touches credentials.';

const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  quickbooks: 'QuickBooks',
  plaid: 'Bank (Plaid)',
  salesforce: 'Salesforce',
  littlegreenlight: 'Little Green Light',
  google_workspace: 'Google Workspace',
  stripe: 'Stripe',
  bloomerang: 'Bloomerang',
  donorperfect: 'DonorPerfect',
  kindful: 'Kindful',
  neoncrm: 'Neon CRM',
  blackbaud: 'Blackbaud',
  financialedge: 'Financial Edge',
  hubspot: 'HubSpot',
  mailchimp: 'Mailchimp',
  givebutter: 'Givebutter',
  zeffy: 'Zeffy',
  submittable: 'Submittable',
  ramp: 'Ramp',
  brex: 'Brex',
  donorbox: 'Donorbox',
  eventbrite: 'Eventbrite',
  mailerlite: 'MailerLite',
  jotform: 'Jotform',
};

/**
 * One provider's read shape. `columns` is the EXPLICIT select list and is the
 * security boundary of this file: adding a token column here would leak it.
 */
interface ProviderSpec {
  key: string;
  label: string;
  table: string;
  columns: string;
  /** Reads the row into a connected boolean. Providers disagree; see the header. */
  connected: (row: Record<string, unknown>) => boolean;
  /** The human-readable account name, when the provider stores one. */
  name: (row: Record<string, unknown>) => string | null;
  lastSync: (row: Record<string, unknown>) => string | null;
  error: (row: Record<string, unknown>) => string | null;
}

const str = (v: unknown): string | null => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length > 0 ? s : null;
};

const bounded = (v: unknown): string | null => {
  const s = str(v);
  return s === null ? null : s.slice(0, MAX_ERROR_CHARS);
};

const PROVIDERS: readonly ProviderSpec[] = [
  {
    key: 'quickbooks',
    label: 'QuickBooks',
    table: 'qb_connections',
    columns: 'nonprofit_id, company_name, is_active, last_synced_at, sync_error',
    connected: (r) => r.is_active === true,
    name: (r) => str(r.company_name),
    lastSync: (r) => str(r.last_synced_at),
    error: (r) => bounded(r.sync_error),
  },
  {
    key: 'plaid',
    label: 'Bank (Plaid)',
    table: 'plaid_connections',
    columns: 'nonprofit_id, institution_name, status, last_sync_at, error_message',
    // Plaid has NO is_active column. Anything other than an explicit bad state
    // counts as connected, and an absent status is treated as connected because
    // the row only exists once a link succeeded.
    connected: (r) => {
      const s = (str(r.status) ?? '').toLowerCase();
      return s !== 'disconnected' && s !== 'revoked' && s !== 'error';
    },
    name: (r) => str(r.institution_name),
    lastSync: (r) => str(r.last_sync_at),
    error: (r) => bounded(r.error_message),
  },
  {
    key: 'salesforce',
    label: 'Salesforce',
    table: 'sf_connections',
    columns: 'nonprofit_id, org_name, is_active, last_synced_at, sync_error',
    connected: (r) => r.is_active === true,
    name: (r) => str(r.org_name),
    lastSync: (r) => str(r.last_synced_at),
    error: (r) => bounded(r.sync_error),
  },
  {
    key: 'littlegreenlight',
    label: 'Little Green Light',
    table: 'lgl_connections',
    columns: 'nonprofit_id, account_name, is_active, last_synced_at, sync_error',
    connected: (r) => r.is_active === true,
    name: (r) => str(r.account_name),
    lastSync: (r) => str(r.last_synced_at),
    error: (r) => bounded(r.sync_error),
  },
  {
    key: 'google_workspace',
    label: 'Google Workspace',
    table: 'google_workspace_connections',
    // No status column of any kind: the row's existence plus connected_at is it.
    columns: 'nonprofit_id, google_email, connected_at, last_used_at',
    connected: (r) => str(r.connected_at) !== null,
    name: (r) => str(r.google_email),
    lastSync: (r) => str(r.last_used_at),
    error: () => null,
  },
];

interface IntegrationStatusEntry {
  provider: string;
  label: string;
  connected: boolean;
  account?: string | null;
  authType?: string | null;
  status?: string | null;
  lastSyncedAt: string | null;
  lastSync: string | null;
  error: string | null;
  reauthRequired: boolean;
}

const isAuthErrorMessage = (msg: string | null): boolean =>
  msg !== null &&
  /\b(reauth|unauthorized|invalid[_\s-]?token|token\s+expired|expired\s+token|401|invalid\s+api\s+key|revoked)\b/i.test(
    msg,
  );

const laterIso = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
};

const labelForProvider = (key: string): string =>
  PROVIDER_LABELS[key] ??
  key
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const getIntegrationStatusHandler: CapabilityHandler = async (_args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };

  const byProvider = new Map<string, IntegrationStatusEntry>();
  const unreadable: string[] = [];

  for (const p of PROVIDERS) {
    // Per provider, fail SOFT. One missing table or one permission error must not
    // turn "your bank is connected" into a total failure: the honest answer is
    // the providers we could read, plus which we could not.
    const { data, error } = await ctx.db
      .from(p.table)
      .select(p.columns)
      .eq('nonprofit_id', nonprofitId)
      .limit(1);

    if (error) {
      unreadable.push(p.key);
      continue;
    }

    const row = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
    if (!row) {
      byProvider.set(p.key, {
        provider: p.key,
        label: p.label,
        connected: false,
        lastSyncedAt: null,
        lastSync: null,
        error: null,
        reauthRequired: false,
      });
      continue;
    }
    const syncTime = p.lastSync(row);
    const errText = p.error(row);
    const rawStatus = (str(row.status) ?? '').toLowerCase();
    byProvider.set(p.key, {
      provider: p.key,
      label: p.label,
      connected: p.connected(row),
      account: p.name(row),
      status: rawStatus || null,
      lastSyncedAt: syncTime,
      lastSync: syncTime,
      error: errText,
      reauthRequired: rawStatus === 'reauth_required' || isAuthErrorMessage(errText),
    });
  }

  const unifiedRes = await ctx.db
    .from('integration_connectors')
    .select(INTEGRATION_CONNECTORS_STATUS_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .limit(MAX_UNIFIED_CONNECTOR_ROWS);

  const connectorRegistryUnreadable = Boolean(unifiedRes.error);
  if (!unifiedRes.error && Array.isArray(unifiedRes.data)) {
    for (const raw of unifiedRes.data) {
      if (typeof raw !== 'object' || raw === null) continue;
      const row = raw as Record<string, unknown>;
      const rawProvider = str(row.provider);
      if (!rawProvider) continue;

      const provider = canonicalProvider(rawProvider);
      const status = (str(row.status) ?? '').toLowerCase();
      const isEnabled = row.is_enabled !== false;
      const rowConnected = UNIFIED_LIVE_STATUSES.has(status) && isEnabled;
      const rowLastSync = str(row.last_synced_at);
      const rowError = bounded(row.error_message);
      const rowAuthType = str(row.auth_type);
      const rowReauth = status === 'reauth_required' || isAuthErrorMessage(rowError);

      const existing = byProvider.get(provider);
      if (existing) {
        const mergedConnected = existing.connected || rowConnected;
        const mergedLastSync = laterIso(existing.lastSync, rowLastSync);
        const mergedError =
          mergedConnected &&
          ((existing.connected && !existing.error) || (rowConnected && !rowError))
            ? rowConnected
              ? rowError
              : existing.error
            : (rowError ?? existing.error);
        const mergedReauth = !mergedConnected
          ? existing.reauthRequired || rowReauth
          : status === 'reauth_required' || isAuthErrorMessage(mergedError);

        byProvider.set(provider, {
          ...existing,
          connected: mergedConnected,
          authType: rowAuthType ?? existing.authType ?? null,
          status: status || existing.status || null,
          lastSyncedAt: mergedLastSync,
          lastSync: mergedLastSync,
          error: mergedError,
          reauthRequired: mergedReauth,
        });
      } else {
        byProvider.set(provider, {
          provider,
          label: labelForProvider(provider),
          connected: rowConnected,
          authType: rowAuthType,
          status: status || null,
          lastSyncedAt: rowLastSync,
          lastSync: rowLastSync,
          error: rowError,
          reauthRequired: rowReauth,
        });
      }
    }
  }

  const integrations = [...byProvider.values()];
  const connected = integrations.filter((i) => i.connected === true);
  const reauthRequiredProviders = integrations
    .filter((i) => i.reauthRequired === true)
    .map((i) => i.provider);

  return {
    ok: true,
    data: {
      nonprofitId,
      connectedCount: connected.length,
      connectedProviders: connected.map((i) => i.provider),
      reauthRequiredProviders,
      integrations,
      unreadable,
      connectorRegistryUnreadable,
      syncCadenceMinutes: 15,
      continuousSyncNote: CONTINUOUS_SYNC_NOTE,
      supportedCatalog: [
        'Kindful',
        'Bloomerang',
        'DonorPerfect',
        'Neon CRM',
        'Blackbaud',
        'Little Green Light',
        'Salesforce',
        'QuickBooks',
        'Financial Edge',
        'Plaid',
        'Stripe',
        'HubSpot',
        'Mailchimp',
        'Google Workspace',
        'Givebutter',
        'Zeffy',
        'Submittable',
        'Donorbox',
        'Ramp',
        'Brex',
        'Eventbrite',
        'MailerLite',
        'Jotform',
      ],
      csvImportPath:
        'Donors > Import Donors (upload a CSV export of constituents and gifts to import giving history without disconnecting your existing CRM)',
    },
    provenance: {
      source: [...PROVIDERS.map((p) => p.table), 'integration_connectors'].join(', '),
      asOf: new Date().toISOString(),
    },
  };
};

const getIntegrationStatus: Capability = {
  name: 'get_integration_status',
  description:
    'Use when the user asks whether an integration is connected, why financial or ' +
    'donor data is missing, or what to connect. Returns per-provider connection status ' +
    'across unified connectors and legacy connections, reauth flags, continuous 15-minute ' +
    'local sync metadata, the supported connector catalog, and the zero-disruption CSV ' +
    'import path (Donors > Import Donors). Returns connection STATUS only and can ' +
    'never connect anything, call external APIs, or read a credential. Call this before ' +
    'telling a user their data is missing, so the answer names which source is not connected.',
  access: 'read',
  scope: 'workspace',
  // 'finance' rather than a new 'integrations' domain: CapabilityDomain is a
  // closed union consumed by routing and the manifest, and connection state is
  // asked about from the Financials workspace. Widening the union is a contract
  // change and does not belong in a read-only cell.
  domain: 'finance',
  input: { type: 'object', properties: {}, required: [] },
  output: {
    type: 'object',
    description: 'Per-provider connection status for this organization.',
    fields: {
      connectedCount: { type: 'number' },
      connectedProviders: { type: 'array' },
      reauthRequiredProviders: { type: 'array' },
      integrations: { type: 'array' },
      unreadable: { type: 'array' },
      syncCadenceMinutes: { type: 'number' },
      continuousSyncNote: { type: 'string' },
    },
  },
  preconditions: { requiredEntities: [], requiresAuth: true },
  handler: getIntegrationStatusHandler,
  tags: ['integrations', 'finance', 'donors', 'overview'],
};

/** Exported for the catalog and for the security test that pins the select lists. */
export const INTEGRATION_STATUS_CAPABILITIES: readonly Capability[] = [getIntegrationStatus];

/** Every table `get_integration_status` touches; never any credential vault table. */
export const INTEGRATION_STATUS_TABLES: readonly string[] = [
  ...PROVIDERS.map((p) => p.table),
  'integration_connectors',
];

/** Exported so a test can assert no credential column is ever selected. */
export const INTEGRATION_STATUS_SELECT_LISTS: readonly string[] = [
  ...PROVIDERS.map((p) => p.columns),
  INTEGRATION_CONNECTORS_STATUS_COLUMNS,
];

/** One provider's connection as its own legacy per-provider table reports it. */
export interface LegacyConnectionRead {
  connected: boolean;
  lastSyncedAt: string | null;
  table: string;
}

/**
 * Read one provider's connection from its per-provider table, with the SAME
 * column list and the SAME connected predicate `get_integration_status` uses, so
 * the connector read bridge and the status verb can never disagree about whether
 * a provider is connected. `undefined` means this provider has no legacy table
 * (its connection, if any, lives on `integration_connectors`); `null` means the
 * table exists but could not be read.
 */
export async function readLegacyConnection(
  db: CapabilityContext['db'],
  nonprofitId: string,
  providerKey: string,
): Promise<LegacyConnectionRead | null | undefined> {
  const p = PROVIDERS.find((spec) => spec.key === providerKey);
  if (!p) return undefined;
  const { data, error } = await db
    .from(p.table)
    .select(p.columns)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
  if (!row) return { connected: false, lastSyncedAt: null, table: p.table };
  return { connected: p.connected(row), lastSyncedAt: p.lastSync(row), table: p.table };
}
