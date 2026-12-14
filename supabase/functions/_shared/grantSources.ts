import sourceDefinitions from './grantSources.json' with { type: 'json' };

export type GrantSourceDefinition = {
  key: string;
  name: string;
  country: string;
  region: string | null;
  sourceType: 'federal' | 'state' | 'local' | 'foundation' | 'corporate' | 'international';
  adapter: string;
  mode: 'api' | 'html_index' | 'curated_agency';
  baseUrl: string;
  seedUrls: string[];
  allowedDomains: string[];
  enabled: boolean;
  schedule: string;
  probeStatus?: 'passed' | 'pending' | 'failed' | 'unknown';
  /** cached | federated | metadata_only */
  ingestTier?: 'cached' | 'federated' | 'metadata_only' | null;
  ingestVersion?: string | null;
  dedupeStrategy?: string | null;
  rfpDiscoveryOrder?: string[];
  priority?: number | null;
  harvestMaxConcurrency?: number | null;
  rateLimitRps?: number | null;
};

export type GrantSourceStatus = {
  key: string;
  name: string;
  region: string | null;
  sourceType: string;
  adapter: string;
  mode: string;
  enabled: boolean;
  schedule: string;
  probeStatus: string;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  lastRunStats: Record<string, any>;
  grantsCount: number;
  countsByProcessingState: Record<string, number>;
};

export const GRANT_SOURCE_DEFINITIONS: GrantSourceDefinition[] =
  sourceDefinitions as GrantSourceDefinition[];

export const GRANT_SOURCE_KEYS = new Set(
  GRANT_SOURCE_DEFINITIONS.map((definition) => definition.key),
);

const SOURCE_ALIASES: Record<string, string[]> = {
  all: GRANT_SOURCE_DEFINITIONS.map((definition) => definition.key),
  federal: ['grants_gov'],
  'grants-gov': ['grants_gov'],
  grants_gov: ['grants_gov'],
  // Retired 2026-11-02. Old callers that still say simpler harvest Grants.gov.
  simpler: ['grants_gov'],
  simpler_grants_gov: ['grants_gov'],
  california: ['california_state_portal'],
  state: GRANT_SOURCE_DEFINITIONS.filter((definition) => definition.sourceType === 'state').map(
    (definition) => definition.key,
  ),
  ca: ['california_state_portal'],
  ca_nv: ['california_state_portal', 'nevada_state_portal'],
  virtual_ca_nv: ['california_state_portal', 'nevada_state_portal'],
  nv: ['nevada_state_portal'],
  nevada: ['nevada_state_portal'],
  ny: ['new_york_state_portal'],
  tx: ['texas_state_portal'],
  fl: ['florida_state_portal'],
  wa: ['washington_state_portal'],
};

export const resolveGrantSourceKeys = (requestedSources?: string[] | null) => {
  if (!requestedSources || requestedSources.length === 0) {
    return [...SOURCE_ALIASES.all];
  }

  const resolved = new Set<string>();
  requestedSources.forEach((rawSource) => {
    const normalized = (rawSource || '').trim().toLowerCase();
    if (!normalized) return;

    if (GRANT_SOURCE_KEYS.has(normalized)) {
      resolved.add(normalized);
      return;
    }

    (SOURCE_ALIASES[normalized] || []).forEach((sourceKey) => resolved.add(sourceKey));
  });

  return resolved.size > 0 ? [...resolved] : [...SOURCE_ALIASES.all];
};

export const getGrantSourceDefinition = (key: string) =>
  GRANT_SOURCE_DEFINITIONS.find((definition) => definition.key === key) || null;

const buildDefaultRunStats = (definition: GrantSourceDefinition) => ({
  probe_status: definition.probeStatus || (definition.enabled ? 'passed' : 'pending'),
  probe_ok: null as boolean | null,
  probe_latency_ms: null as number | null,
  probe_sample_count: null as number | null,
  probe_checked_at: null,
  harvest_status: null,
  harvest_checked_at: null,
  inserted: 0,
  updated: 0,
  failed: 0,
  ready_count: 0,
  error_summary: null,
});

export const syncGrantSourceRegistry = async (supabase: any) => {
  const { data: existingRows, error } = await supabase.from('grant_sources').select('*');
  if (error) throw error;

  const existingByKey = new Map<string, any>();
  (existingRows || []).forEach((row: Record<string, any>) => {
    if (row.key) {
      existingByKey.set(row.key, row);
    }
  });

  const syncedRows: Record<string, any>[] = [];

  for (const definition of GRANT_SOURCE_DEFINITIONS) {
    const payload = {
      key: definition.key,
      name: definition.name,
      country: definition.country,
      region: definition.region,
      source_type: definition.sourceType,
      adapter: definition.adapter,
      mode: definition.mode,
      base_url: definition.baseUrl,
      seed_urls: definition.seedUrls,
      allowed_domains: definition.allowedDomains,
      enabled: definition.enabled,
      schedule: definition.schedule,
      ingest_tier: definition.ingestTier ?? null,
      ingest_version: definition.ingestVersion ?? 'ingestion_v1',
      dedupe_strategy: definition.dedupeStrategy ?? null,
      rfp_discovery_order: definition.rfpDiscoveryOrder ?? [],
      priority: definition.priority ?? 100,
      harvest_max_concurrency: definition.harvestMaxConcurrency ?? null,
      rate_limit_rps: definition.rateLimitRps ?? null,
      last_run_stats: buildDefaultRunStats(definition),
    };

    const existing = existingByKey.get(definition.key);
    const result = existing
      ? await supabase
          .from('grant_sources')
          .update({
            ...payload,
            last_run_stats: {
              ...buildDefaultRunStats(definition),
              ...(existing.last_run_stats || {}),
              probe_status:
                existing.last_run_stats?.probe_status || payload.last_run_stats.probe_status,
            },
          })
          .eq('id', existing.id)
          .select('*')
          .single()
      : await supabase.from('grant_sources').insert(payload).select('*').single();

    if (result.error) throw result.error;
    syncedRows.push(result.data);
  }

  return syncedRows;
};

const toStateCountMap = (rows: Record<string, any>[] = []) =>
  rows.reduce<Record<string, number>>((acc, row) => {
    const key = row.processing_state || 'unknown';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

export const listGrantSourceStatuses = async (
  supabase: any,
  requestedSources?: string[] | null,
) => {
  await syncGrantSourceRegistry(supabase);
  const sourceKeys = resolveGrantSourceKeys(requestedSources);

  const { data: sourceRows, error } = await supabase
    .from('grant_sources')
    .select('*')
    .in('key', sourceKeys)
    .order('country', { ascending: true })
    .order('region', { ascending: true, nullsFirst: true })
    .order('name', { ascending: true });

  if (error) throw error;

  const { data: grantRows, error: grantsError } = await supabase
    .from('grant_opportunities')
    .select('grant_source_id, processing_state')
    .in(
      'grant_source_id',
      (sourceRows || []).map((row: Record<string, any>) => row.id),
    );

  if (grantsError) throw grantsError;

  const grantsBySourceId = new Map<string, Record<string, any>[]>();
  (grantRows || []).forEach((row: Record<string, any>) => {
    const bucket = grantsBySourceId.get(row.grant_source_id) || [];
    bucket.push(row);
    grantsBySourceId.set(row.grant_source_id, bucket);
  });

  return (sourceRows || []).map((row: Record<string, any>) => {
    const countsByProcessingState = toStateCountMap(grantsBySourceId.get(row.id) || []);
    return {
      key: row.key,
      name: row.name,
      region: row.region || null,
      sourceType: row.source_type,
      adapter: row.adapter,
      mode: row.mode || 'api',
      enabled: Boolean(row.enabled),
      schedule: row.schedule || 'daily',
      probeStatus:
        row.last_run_stats?.probe_status ||
        row.last_run_status ||
        (row.enabled ? 'passed' : 'pending'),
      lastRunAt: row.last_run_at || null,
      lastRunStatus: row.last_run_status || null,
      lastRunStats: row.last_run_stats || {},
      grantsCount: grantsBySourceId.get(row.id)?.length || 0,
      countsByProcessingState,
    } satisfies GrantSourceStatus;
  });
};

export const sourceIsOperational = (status: GrantSourceStatus) =>
  status.enabled && status.probeStatus === 'passed';
