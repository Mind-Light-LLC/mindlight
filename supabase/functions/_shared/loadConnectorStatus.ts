/**
 * Connector-status loader (Phase 0 of the integration rework).
 *
 * Reads the canonical `integration_connectors` surface plus the two legacy
 * tables (`plaid_connections`, `qb_connections`) and returns a small, normalized
 * array describing what each org has connected, synced, or errored. This is the
 * single read both Phil's prompt assembly and the client UI consume so that
 * "what is connected and is it fresh?" has one answer.
 *
 * The canonical connector wins when present; a legacy row only contributes a
 * synthetic entry for a provider that has no canonical connector yet (orgs that
 * connected before the unified `integration_connectors` table existed).
 */
import { getConnectorReviewSurface } from './connectorPlatform.ts';
import { normalizeProviderKey } from './connectorGovernance.ts';

export type NormalizedConnectorStatus =
  'draft' | 'connected' | 'syncing' | 'disconnected' | 'degraded' | 'error' | 'unknown';

export interface ConnectorStatusEntry {
  provider: string;
  status: NormalizedConnectorStatus;
  lastSyncedAt: string | null;
  errorCount: number;
  warningCount: number;
  connected: boolean;
  /** 'connector' for canonical rows, 'legacy' for plaid/qb/lgl/sf fallbacks. */
  source: 'connector' | 'legacy';
  syncedTotals?: Record<string, number>;
}

function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readSyncedTotalsBag(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && !k.endsWith('_amount')) {
      out[k] = Math.floor(v);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function reviewLastSyncedAt(review: Record<string, any>): string | null {
  return (
    review.last_synced_at || review.latest_run?.finished_at || review.latest_run?.started_at || null
  );
}

const CONNECTED_STATUSES = new Set(['connected', 'syncing', 'degraded']);

function isConnected(review: Record<string, any>): boolean {
  if (review.is_enabled === false) return false;
  return CONNECTED_STATUSES.has(String(review.status || ''));
}

function fromConnectorReview(review: Record<string, any>): ConnectorStatusEntry {
  const syncedTotals =
    readSyncedTotalsBag(review.latest_run?.synced_totals) ??
    readSyncedTotalsBag(review.latest_run?.canonical_totals);
  return {
    provider: normalizeProviderKey(review.provider || ''),
    status: (review.status as NormalizedConnectorStatus) || 'unknown',
    lastSyncedAt: reviewLastSyncedAt(review),
    errorCount: toCount(review.latest_error_count),
    warningCount: toCount(review.latest_warning_count),
    connected: isConnected(review),
    source: 'connector',
    ...(syncedTotals ? { syncedTotals } : {}),
  };
}

/** Map a legacy plaid_connections.status into the canonical connector status. */
function legacyPlaidStatus(row: Record<string, any>): NormalizedConnectorStatus {
  const raw = String(row.status || '').toLowerCase();
  if (raw === 'active') return 'connected';
  if (raw === 'error' || row.error_code) return 'error';
  if (raw === 'disconnected' || raw === 'revoked') return 'disconnected';
  return raw ? 'degraded' : 'unknown';
}

async function loadLegacyPlaid(
  supabase: any,
  nonprofitId: string,
): Promise<ConnectorStatusEntry | null> {
  const { data, error } = await supabase
    .from('plaid_connections')
    .select('status, error_code, error_message, last_sync_at, transactions_last_synced_at')
    .eq('nonprofit_id', nonprofitId)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;

  const status = legacyPlaidStatus(row);
  return {
    provider: 'plaid',
    status,
    lastSyncedAt: row.transactions_last_synced_at || row.last_sync_at || null,
    errorCount: row.error_code || row.error_message ? 1 : 0,
    warningCount: 0,
    connected: status === 'connected',
    source: 'legacy',
  };
}

async function loadLegacyQuickBooks(
  supabase: any,
  nonprofitId: string,
): Promise<ConnectorStatusEntry | null> {
  const { data, error } = await supabase
    .from('qb_connections')
    .select('is_active, sync_error, last_synced_at')
    .eq('nonprofit_id', nonprofitId)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;

  const hasError = !!row.sync_error;
  const active = row.is_active !== false;
  const status: NormalizedConnectorStatus = !active
    ? 'disconnected'
    : hasError
      ? 'error'
      : 'connected';
  return {
    provider: 'quickbooks',
    status,
    lastSyncedAt: row.last_synced_at || null,
    errorCount: hasError ? 1 : 0,
    warningCount: 0,
    connected: active && !hasError,
    source: 'legacy',
  };
}

async function loadLegacyLgl(
  supabase: any,
  nonprofitId: string,
): Promise<ConnectorStatusEntry | null> {
  try {
    const { data, error } = await supabase
      .from('lgl_connections')
      .select(
        'is_active, sync_error, last_synced_at, total_constituents_synced, total_gifts_synced',
      )
      .eq('nonprofit_id', nonprofitId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error) return null;
    const row = data?.[0];
    if (!row) return null;
    const hasError = !!row.sync_error;
    const active = row.is_active !== false;
    const status: NormalizedConnectorStatus = !active
      ? 'disconnected'
      : hasError
        ? 'error'
        : 'connected';
    const syncedTotals = readSyncedTotalsBag({
      constituents: row.total_constituents_synced,
      gifts: row.total_gifts_synced,
    });
    return {
      provider: 'littlegreenlight',
      status,
      lastSyncedAt: row.last_synced_at || null,
      errorCount: hasError ? 1 : 0,
      warningCount: 0,
      connected: active && !hasError,
      source: 'legacy',
      ...(syncedTotals ? { syncedTotals } : {}),
    };
  } catch {
    return null;
  }
}

async function loadLegacySalesforce(
  supabase: any,
  nonprofitId: string,
): Promise<ConnectorStatusEntry | null> {
  try {
    const { data, error } = await supabase
      .from('sf_connections')
      .select(
        'is_active, sync_error, last_synced_at, total_contacts_synced, total_donations_synced',
      )
      .eq('nonprofit_id', nonprofitId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error) return null;
    const row = data?.[0];
    if (!row) return null;
    const hasError = !!row.sync_error;
    const active = row.is_active !== false;
    const status: NormalizedConnectorStatus = !active
      ? 'disconnected'
      : hasError
        ? 'error'
        : 'connected';
    const syncedTotals = readSyncedTotalsBag({
      contacts: row.total_contacts_synced,
      donations: row.total_donations_synced,
    });
    return {
      provider: 'salesforce',
      status,
      lastSyncedAt: row.last_synced_at || null,
      errorCount: hasError ? 1 : 0,
      warningCount: 0,
      connected: active && !hasError,
      source: 'legacy',
      ...(syncedTotals ? { syncedTotals } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Load a normalized connector-status array for a nonprofit. Canonical
 * `integration_connectors` rows take precedence; legacy plaid/qb/lgl/sf rows only fill
 * gaps for providers without a canonical connector. The result is provider-keyed
 * and stable, suitable for both Phil's prompt and the client UI.
 */
export async function loadConnectorStatus(
  supabase: any,
  nonprofitId: string,
): Promise<ConnectorStatusEntry[]> {
  if (!nonprofitId) return [];

  const reviews = await getConnectorReviewSurface(supabase, nonprofitId);
  // Annotated: `getConnectorReviewSurface` resolves to `any`, so the map came
  // back `any` too and the next callback's parameter had nothing to infer from.
  const canonical: ConnectorStatusEntry[] = (reviews || []).map(fromConnectorReview);
  const seen = new Set(canonical.map((entry) => entry.provider));

  const [legacyPlaid, legacyQb, legacyLgl, legacySf] = await Promise.all([
    seen.has('plaid') ? Promise.resolve(null) : loadLegacyPlaid(supabase, nonprofitId),
    seen.has('quickbooks') ? Promise.resolve(null) : loadLegacyQuickBooks(supabase, nonprofitId),
    seen.has('littlegreenlight') ? Promise.resolve(null) : loadLegacyLgl(supabase, nonprofitId),
    seen.has('salesforce') ? Promise.resolve(null) : loadLegacySalesforce(supabase, nonprofitId),
  ]);

  const entries = [...canonical];
  if (legacyPlaid) entries.push(legacyPlaid);
  if (legacyQb) entries.push(legacyQb);
  if (legacyLgl) entries.push(legacyLgl);
  if (legacySf) entries.push(legacySf);

  return entries.sort((a, b) => a.provider.localeCompare(b.provider));
}

/**
 * Render the connector-status array into a compact text block for Phil's prompt.
 * Honest framing: connectors that are stale, errored, or never started are
 * called out explicitly so Phil does not imply data is fresh when it is not.
 */
const SUPPORTED_CONNECTOR_GUIDANCE =
  'Supported connectors available across the 99-tool catalog (including QuickBooks, Plaid, Stripe, ' +
  'Bloomerang, DonorPerfect, Little Green Light, Kindful, Neon CRM, Blackbaud, Financial Edge, ' +
  'Salesforce, HubSpot, Mailchimp, Submittable, Keela, PayBee, Givebutter, Donorbox, Ramp, Brex, ' +
  'Monday, Airtable, Gusto, HMIS, and Google Workspace). Call `read_connected_source` with any ' +
  'connected `provider` slug to read and cite records synced from that specific source.';

export function formatConnectorStatusForPrompt(entries: ConnectorStatusEntry[]): string {
  if (!entries.length) {
    return (
      'No integrations connected. The org has not connected any financial or CRM source yet.\n' +
      SUPPORTED_CONNECTOR_GUIDANCE
    );
  }
  const lines = entries
    .map((entry) => {
      const synced = entry.lastSyncedAt ? `last synced ${entry.lastSyncedAt}` : 'never synced';
      const totals = entry.syncedTotals
        ? Object.entries(entry.syncedTotals)
            .map(([k, v]) => `${v} ${k}`)
            .join(', ')
        : '';
      const totalsClause = totals ? `, synced: ${totals}` : '';
      const issues: string[] = [];
      if (entry.errorCount > 0) issues.push(`${entry.errorCount} error(s)`);
      if (entry.warningCount > 0) issues.push(`${entry.warningCount} warning(s)`);
      const issueText = issues.length ? `, ${issues.join(', ')}` : '';
      const connected = entry.connected ? 'connected' : 'not connected';
      return `- ${entry.provider}: status=${entry.status} (${connected}), ${synced}${totalsClause}${issueText}`;
    })
    .join('\n');
  return `${lines}\n${SUPPORTED_CONNECTOR_GUIDANCE}`;
}
