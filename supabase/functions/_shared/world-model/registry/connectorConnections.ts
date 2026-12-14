/**
 * Whether an organization actually has a connector connected, answered from the
 * two places a connection can live.
 *
 * WHY TWO. The four providers wired before the connector layer existed
 * (QuickBooks, Plaid, Salesforce, Little Green Light) keep their connection on a
 * per-provider table (`qb_connections`, `lgl_connections`, ...), read with the
 * exact predicate `get_integration_status` uses (`readLegacyConnection`). Every
 * connector since, and every spec-driven one to come, records its connection on
 * `integration_connectors`, one row per (organization, provider). A new spec
 * therefore needs no entry here: its connection is found on the unified table by
 * its slug.
 *
 * Checked on production 2026-09-23: `integration_connectors` holds zero rows and
 * `lgl_connections` holds the one live connection, so reading only the unified
 * table would report the one organization with real synced data as disconnected.
 *
 * SECURITY. `integration_connectors` carries `cursor`, `settings` and
 * `account_metadata` jsonb beside the status. None of them is selected: the
 * select list below is the boundary, as it is in integrationStatusCapabilities.
 *
 * Fail SOFT per source: an unreadable table contributes nothing and is reported,
 * never turned into a claim that the provider is connected.
 *
 * No `any`. No em dashes.
 */

import { PROVIDER_ALIASES } from '../../connectorRegistry.ts';
import { readLegacyConnection } from './integrationStatusCapabilities.ts';
import type { CapabilityContext } from './types.ts';

/** `integration_connectors.status` values that mean the connection is live for local reads. */
const LIVE_STATUSES: ReadonlySet<string> = new Set(['connected', 'syncing', 'degraded']);

/** `integration_connectors.status` values healthy enough to stage outbound writes. */
const WRITABLE_STATUSES: ReadonlySet<string> = new Set(['connected']);

/** The explicit select list for `integration_connectors`. No jsonb or secret column. */
export const CONNECTOR_CONNECTION_SELECT_COLUMNS =
  'id, nonprofit_id, provider, status, is_enabled, last_synced_at';

/** Bound on connector rows read per organization. One per provider in practice. */
const MAX_CONNECTOR_ROWS = 50;

const EXTRA_PROVIDER_ALIASES: Readonly<Record<string, string>> = {
  'givebutter-crm': 'givebutter',
  givebutter_crm: 'givebutter',
  'give-butter': 'givebutter',
  neon: 'neoncrm',
  'neon-crm': 'neoncrm',
  neon_crm: 'neoncrm',
  'donor-perfect': 'donorperfect',
  donor_perfect: 'donorperfect',
  'donor-box': 'donorbox',
  donor_box: 'donorbox',
  'little-green-light': 'littlegreenlight',
  'financial-edge': 'financialedge',
  'raisers-edge': 'blackbaud',
  raisers_edge: 'blackbaud',
  "raiser's edge": 'blackbaud',
  'google-workspace': 'google_workspace',
  googleworkspace: 'google_workspace',
  'mailer-lite': 'mailerlite',
  mailer_lite: 'mailerlite',
};

export interface ConnectorConnection {
  provider: string;
  connected: boolean;
  /** `integration_connectors.id` values for this provider; synced rows carry one as `connector_id`. */
  connectorIds: string[];
  /** Subset of `connectorIds` in a healthy `connected` state eligible for staged writes. */
  writableConnectorIds: string[];
  lastSyncedAt: string | null;
  /** Tables that answered for this provider. */
  sources: string[];
  /** True when a table that could hold the answer could not be read. */
  unreadable: boolean;
}

/** Normalize a provider name or alias onto its registry slug. */
export function canonicalProvider(raw: string): string {
  const key = raw.trim().toLowerCase();
  return PROVIDER_ALIASES[key] ?? EXTRA_PROVIDER_ALIASES[key] ?? key;
}

type ConnectorRow = {
  id: string;
  provider: string;
  live: boolean;
  writable: boolean;
  lastSyncedAt: string | null;
};

function toConnectorRow(raw: unknown): ConnectorRow | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.provider !== 'string') return null;
  const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
  const enabled = row.is_enabled !== false;
  return {
    id: row.id,
    provider: canonicalProvider(row.provider),
    live: LIVE_STATUSES.has(status) && enabled,
    writable: WRITABLE_STATUSES.has(status) && enabled,
    lastSyncedAt: typeof row.last_synced_at === 'string' ? row.last_synced_at : null,
  };
}

/** Every `integration_connectors` row for the org, or null when unreadable. */
async function readConnectorRows(
  db: CapabilityContext['db'],
  nonprofitId: string,
): Promise<ConnectorRow[] | null> {
  const { data, error } = await db
    .from('integration_connectors')
    .select(CONNECTOR_CONNECTION_SELECT_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .limit(MAX_CONNECTOR_ROWS);
  if (error) return null;
  const rows = Array.isArray(data) ? data : [];
  return rows.map(toConnectorRow).filter((r): r is ConnectorRow => r !== null);
}

function laterOf(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

/**
 * Resolve the connection of each named provider for one organization. One read
 * of `integration_connectors` plus one per provider that has a legacy table.
 */
export async function resolveConnectorConnections(
  db: CapabilityContext['db'],
  nonprofitId: string,
  providers: readonly string[],
): Promise<Map<string, ConnectorConnection>> {
  const connectorRows = await readConnectorRows(db, nonprofitId);
  const out = new Map<string, ConnectorConnection>();
  for (const raw of providers) {
    const provider = canonicalProvider(raw);
    const mine = (connectorRows ?? []).filter((r) => r.provider === provider && r.live);
    const writableMine = mine.filter((r) => r.writable);
    const conn: ConnectorConnection = {
      provider,
      connected: mine.length > 0,
      connectorIds: mine.map((r) => r.id),
      writableConnectorIds: writableMine.map((r) => r.id),
      lastSyncedAt: mine.reduce<string | null>((acc, r) => laterOf(acc, r.lastSyncedAt), null),
      sources: connectorRows === null ? [] : ['integration_connectors'],
      unreadable: connectorRows === null,
    };
    const legacy = await readLegacyConnection(db, nonprofitId, provider);
    if (legacy === null) {
      conn.unreadable = true;
    } else if (legacy !== undefined) {
      conn.sources.push(legacy.table);
      if (legacy.connected) {
        conn.connected = true;
        conn.lastSyncedAt = laterOf(conn.lastSyncedAt, legacy.lastSyncedAt);
      }
    }
    out.set(provider, conn);
  }
  return out;
}

/** Resolve one provider. */
export async function resolveConnectorConnection(
  db: CapabilityContext['db'],
  nonprofitId: string,
  provider: string,
): Promise<ConnectorConnection> {
  const map = await resolveConnectorConnections(db, nonprofitId, [provider]);
  const key = canonicalProvider(provider);
  return (
    map.get(key) ?? {
      provider: key,
      connected: false,
      connectorIds: [],
      writableConnectorIds: [],
      lastSyncedAt: null,
      sources: [],
      unreadable: true,
    }
  );
}
