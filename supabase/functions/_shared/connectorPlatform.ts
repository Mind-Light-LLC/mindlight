import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

import {
  DEFAULT_MAPPING_VERSION,
  deriveCertificationStatus,
  detectDriftSignals,
  getProviderDefinition,
  previewFieldMappings,
  computeReconciliation,
  normalizeProviderKey,
} from './connectorGovernance.ts';

function arrayToJson(items: Array<Record<string, any> | string> = []) {
  return items.map((item) => (typeof item === 'string' ? { message: item } : item));
}

function nowIso() {
  return new Date().toISOString();
}

/**
 * Connector statuses a sync may run from.
 *
 * The precondition for syncing is holding credentials, not a green last run.
 * `integration_connectors_status_check` on the live database allows exactly
 * `draft, connected, syncing, disconnected, degraded, error`. Only `draft` (never
 * finished connecting) and `disconnected` (credentials cleared by disconnect())
 * genuinely cannot sync. A row left at `syncing` by a timed-out invocation, or
 * at `error` or `degraded` by a bad run, is exactly the row the next sync has
 * to be allowed to repair; refusing it locked the connector out of every later
 * sync, manual and scheduled alike, with no path back but reconnecting.
 */
export const SYNCABLE_CONNECTOR_STATUSES: ReadonlySet<string> = new Set([
  'connected',
  'syncing',
  'degraded',
  'error',
]);

/**
 * Why a connector row cannot sync right now, or null when it can.
 *
 * Named so every adapter refuses for the same reasons and says so the same way,
 * instead of thirteen private `status !== 'connected'` checks that each turned a
 * recoverable state into "Active connector not found".
 */
export function connectorSyncRefusal(
  connector: { status: string; is_enabled?: boolean } | null | undefined,
) {
  if (!connector) return 'no connector row exists for this workspace and provider';
  if (connector.is_enabled === false) return 'the connector is disabled';
  if (!SYNCABLE_CONNECTOR_STATUSES.has(String(connector.status))) {
    return `the connector status is '${connector.status}', which cannot sync`;
  }
  return null;
}

/**
 * Option names as adapters spell them, mapped onto the names this module reads.
 *
 * `BaseAdapter.saveCredentials` and every api-key adapter passed `auth_type` and
 * `account_metadata`, this function read `authType` and `accountMetadata`, and
 * the mismatch was silent: the options fell through the destructuring and the
 * row kept the registry default. Accepting both spellings here is cheaper and
 * safer than finding every caller, and a future caller cannot repeat the miss.
 */
const OPTION_ALIASES: Record<string, string> = {
  nonprofit_id: 'nonprofitId',
  auth_type: 'authType',
  is_primary: 'isPrimary',
  is_enabled: 'isEnabled',
  account_metadata: 'accountMetadata',
  certification_status: 'certificationStatus',
  certification_notes: 'certificationNotes',
  error_message: 'errorMessage',
  last_synced_at: 'lastSyncedAt',
  created_by: 'createdBy',
};

function normalizeConnectorOptions(options: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(options)) {
    out[OPTION_ALIASES[key] ?? key] = value;
  }
  return out;
}

export async function ensureIntegrationConnector(
  supabase: Pick<SupabaseClient, 'from'>,
  rawOptions: Record<string, unknown>,
) {
  const {
    nonprofitId,
    provider,
    category,
    authType,
    status = 'draft',
    isPrimary = false,
    isEnabled,
    capabilities,
    cursor = {},
    settings = {},
    accountMetadata = {},
    certificationStatus = 'draft',
    certificationNotes = null,
    errorMessage = null,
    lastSyncedAt = null,
    createdBy = null,
  } = normalizeConnectorOptions(rawOptions);
  if (typeof nonprofitId !== 'string' || typeof provider !== 'string') {
    throw new Error('Connector options require a workspace and provider');
  }
  const definition = getProviderDefinition(provider);
  const normalizedProvider = normalizeProviderKey(provider);

  const { data, error } = await supabase
    .from('integration_connectors')
    .upsert(
      {
        nonprofit_id: nonprofitId,
        provider: normalizedProvider,
        category: category || definition.category,
        auth_type: authType || definition.authType,
        status,
        certification_status: certificationStatus,
        certification_notes: certificationNotes,
        is_primary: isPrimary,
        // Only written when the caller says so. A connect passes true, because
        // disconnect() sets false and a reconnect that left it false stayed
        // invisible to the scheduled sweep forever. Every other caller leaves the
        // stored value alone.
        ...(typeof isEnabled === 'boolean' ? { is_enabled: isEnabled } : {}),
        capabilities: capabilities || definition.capabilities,
        cursor,
        settings,
        account_metadata: accountMetadata,
        error_message: errorMessage,
        last_synced_at: lastSyncedAt,
        created_by: createdBy,
        updated_at: nowIso(),
      },
      { onConflict: 'nonprofit_id,provider' },
    )
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function getIntegrationConnector(
  supabase: any,
  nonprofitId: string,
  provider: string,
) {
  const normalizedProvider = normalizeProviderKey(provider);
  const { data, error } = await supabase
    .from('integration_connectors')
    .select('*')
    .eq('nonprofit_id', nonprofitId)
    .eq('provider', normalizedProvider)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data || null;
}

export async function listIntegrationConnectors(supabase: any, nonprofitId: string) {
  const { data, error } = await supabase
    .from('integration_connectors')
    .select('*')
    .eq('nonprofit_id', nonprofitId);
  if (error) throw error;
  return data || [];
}

export async function startSyncRun(
  supabase: any,
  {
    connectorId,
    nonprofitId,
    provider,
    mode = 'incremental',
    mappingVersion = DEFAULT_MAPPING_VERSION,
    sourceTotals = {},
    sourceFields = [],
    mappedFields = [],
    sampleRecords = [],
  }: Record<string, any>,
) {
  const normalizedProvider = normalizeProviderKey(provider);
  const { data, error } = await supabase
    .from('integration_sync_runs')
    .insert({
      connector_id: connectorId,
      nonprofit_id: nonprofitId,
      provider: normalizedProvider,
      mode,
      status: 'running',
      mapping_version: mappingVersion,
      source_totals: sourceTotals,
      source_fields: sourceFields,
      mapped_fields: mappedFields,
      sample_records: sampleRecords,
      started_at: nowIso(),
    })
    .select('*')
    .single();

  if (error) throw error;

  await supabase
    .from('integration_connectors')
    .update({ status: 'syncing', updated_at: nowIso() })
    .eq('id', connectorId);

  return data;
}

export async function finalizeSyncRun(
  supabase: any,
  {
    connectorId,
    runId,
    nonprofitId,
    provider,
    sourceTotals = {},
    syncedTotals = {},
    canonicalTotals = {},
    sourceFields = [],
    mappedFields = [],
    sampleRecords = [],
    warnings = [],
    errors = [],
    cursor = {},
    amountTolerance = 0.02,
    countTolerance = 0,
    startedAt = null,
  }: Record<string, any>,
) {
  const reconciliation = computeReconciliation({
    sourceTotals,
    canonicalTotals,
    amountTolerance,
    countTolerance,
  });
  const driftSignals = detectDriftSignals({
    sourceFields,
    mappedFields,
    previousTotals: {},
    currentTotals: canonicalTotals,
  });
  const errorPayload = arrayToJson(errors);
  const warningPayload = arrayToJson(warnings);

  const status =
    errorPayload.length > 0
      ? 'failed'
      : reconciliation.status === 'failed' ||
          driftSignals.some((signal) => signal.severity === 'high')
        ? 'degraded'
        : 'success';
  const certificationStatus = deriveCertificationStatus({
    reconciliation,
    driftSignals,
    errorCount: errorPayload.length,
  });
  const finishedAt = nowIso();
  const durationMs = startedAt ? Date.parse(finishedAt) - Date.parse(startedAt) : null;

  const { data, error } = await supabase
    .from('integration_sync_runs')
    .update({
      status,
      synced_totals: syncedTotals,
      canonical_totals: canonicalTotals,
      source_fields: sourceFields,
      mapped_fields: mappedFields,
      reconciliation,
      drift_signals: driftSignals,
      warnings: warningPayload,
      errors: errorPayload,
      sample_records: sampleRecords,
      cursor_after: cursor,
      finished_at: finishedAt,
      duration_ms: durationMs,
    })
    .eq('id', runId)
    .select('*')
    .single();

  if (error) throw error;

  // The run's status and the connector's status are different vocabularies.
  // `integration_connectors_status_check` (live, 2026-09-27) allows
  // draft/connected/syncing/disconnected/degraded/error and nothing else, so
  // the run's 'failed' has to land as 'error'. It used to be written verbatim,
  // the update below was never checked, and the row stayed at 'syncing' after
  // every failed run, which every adapter then refused as "not found".
  const connectorStatus =
    status === 'success' ? 'connected' : status === 'failed' ? 'error' : status;

  const { error: connectorError } = await supabase
    .from('integration_connectors')
    .update({
      status: connectorStatus,
      certification_status: certificationStatus,
      cursor,
      latest_sync_run_id: runId,
      latest_reconciliation: reconciliation,
      latest_drift_signals: driftSignals,
      latest_warning_count: warningPayload.length,
      latest_error_count: errorPayload.length,
      last_synced_at: finishedAt,
      error_message: errorPayload[0]?.message || null,
      updated_at: finishedAt,
    })
    .eq('id', connectorId)
    .eq('nonprofit_id', nonprofitId);

  // A connector row that does not record the run's outcome is the silent
  // failure this function is named for. Thrown, not logged.
  if (connectorError) {
    throw new Error(
      `sync run ${runId} finished as ${status} but the connector row could not be updated: ` +
        connectorError.message,
    );
  }

  return {
    status,
    certificationStatus,
    reconciliation,
    driftSignals,
    run: data,
  };
}

export async function previewMappingsForSource({ sourceFields = [] }: { sourceFields?: string[] }) {
  return previewFieldMappings({ sourceFields });
}

export async function saveFieldMappings(
  supabase: any,
  { connectorId, nonprofitId, provider, mappings = [] }: Record<string, any>,
) {
  if (!Array.isArray(mappings) || mappings.length === 0) {
    return [];
  }

  const rows = mappings.map((mapping) => ({
    connector_id: connectorId,
    nonprofit_id: nonprofitId,
    provider: normalizeProviderKey(provider),
    source_object: mapping.sourceObject || 'unknown',
    source_field: mapping.sourceField,
    canonical_object: mapping.canonicalObject,
    canonical_field: mapping.canonicalField,
    transform_kind: mapping.transformKind || 'direct',
    confidence: mapping.confidence ?? null,
    mapping_config: mapping.mappingConfig || {},
    is_active: mapping.isActive ?? true,
    updated_at: nowIso(),
  }));

  const { data, error } = await supabase
    .from('integration_field_mappings')
    .upsert(rows, {
      onConflict: 'connector_id,source_object,source_field,canonical_object,canonical_field',
    })
    .select('*');

  if (error) throw error;
  return data || [];
}

export async function getConnectorReviewSurface(
  supabase: any,
  nonprofitId: string,
  provider?: string,
) {
  const normalizedProvider = provider ? normalizeProviderKey(provider) : null;
  let connectorQuery = supabase
    .from('integration_connectors')
    .select('*')
    .eq('nonprofit_id', nonprofitId);

  if (normalizedProvider) {
    connectorQuery = connectorQuery.eq('provider', normalizedProvider);
  }

  const { data: connectors, error } = await connectorQuery;
  if (error) throw error;

  const connectorList = connectors || [];
  const connectorIds = connectorList.map((connector: any) => connector.id);
  let latestRuns: any[] = [];

  if (connectorIds.length > 0) {
    const { data: runs, error: runsError } = await supabase
      .from('integration_sync_runs')
      .select('*')
      .in('connector_id', connectorIds)
      .order('started_at', { ascending: false });
    if (runsError) throw runsError;
    latestRuns = runs || [];
  }

  const latestByConnector = latestRuns.reduce((acc: Record<string, any>, run: any) => {
    if (!acc[run.connector_id]) acc[run.connector_id] = run;
    return acc;
  }, {});

  return connectorList.map((connector: any) => ({
    ...connector,
    latest_run: latestByConnector[connector.id] || null,
  }));
}
