import { CONNECTORS } from '@config/integrations/catalog';

const FINANCE_VIEW_PROVIDERS = new Set(
  'quickbooks,plaid,stripe,financialedge,ramp,brex'.split(','),
);

const PROVIDER_LABELS: Record<string, string> = Object.fromEntries([
  ...CONNECTORS.map((c) => [c.key, c.name]),
  ['givebutter', 'Givebutter'],
]);
const PROVIDER_TYPES: Record<string, string> = Object.fromEntries([
  ...CONNECTORS.map((c) => [c.key, c.type]),
  ['givebutter', 'crm'],
]);

export type PhilConnectDestination = {
  label: 'Donor Directory' | 'Finance view';
  linkText: 'Open Donor Directory' | 'Open Finance view';
  href: '/dashboard/donors/directory' | '/dashboard/financials';
  modeKey: 'donors:directory' | 'financials';
};
export type PhilConnectSyncStatus = 'synced' | 'empty' | 'queued';

export interface PhilConnectConfirmation {
  provider: string;
  providerName: string;
  status: PhilConnectSyncStatus;
  syncedCounts: Record<string, number>;
  totalSynced: number;
  sourceTotals?: Record<string, number>;
  totalSource?: number;
  sliceIndex?: number | null;
  estimatedSlices?: number | null;
  quarantinedCount?: number;
  syncRunId?: string | null;
  destination: PhilConnectDestination;
  message: string;
}

const COUNT_KEY_ALIASES: Record<string, string> = Object.fromEntries(
  'total_constituents_synced:constituents,total_gifts_synced:gifts,total_donations_synced:donations,transactionsSynced:transactions,contactsSynced:contacts,donationsSynced:donations,accountsSynced:accounts,constituentsSynced:constituents,giftsSynced:gifts'
    .split(',')
    .map((p) => p.split(':')),
);
export const DIRECT_COUNT_KEYS = new Set(
  'contacts,constituents,donors,donations,gifts,transactions,accounts,pledges,pledge_installments,campaigns,records,invoices,bills,vendors,boards,items'.split(
    ',',
  ),
);
const QUEUED_STATUSES = new Set(['syncing', 'queued', 'pending', 'running']);
const SUMMARY_BAG_KEYS =
  'synced,syncedTotals,synced_totals,canonicalTotals,canonical_totals,syncSummary'.split(',');
const SYNCED_RUN_KEYS = ['synced_totals', 'canonical_totals', 'last_sync_summary'];

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const optNum = (...vs: unknown[]): number | null =>
  vs.find((v): v is number => typeof v === 'number' && Number.isFinite(v)) ?? null;

const mkDest = (
  label: PhilConnectDestination['label'],
  href: PhilConnectDestination['href'],
  modeKey: PhilConnectDestination['modeKey'],
): PhilConnectDestination => ({ label, linkText: `Open ${label}`, href, modeKey });
const FIN_DEST = mkDest('Finance view', '/dashboard/financials', 'financials');
const DONOR_DEST = mkDest('Donor Directory', '/dashboard/donors/directory', 'donors:directory');

export function resolveConnectDestination(provider: string): PhilConnectDestination {
  const k = provider.trim().toLowerCase();
  const t = PROVIDER_TYPES[k];
  return FINANCE_VIEW_PROVIDERS.has(k) || t === 'accounting' || t === 'payments'
    ? FIN_DEST
    : DONOR_DEST;
}

export function sumNonAmountTotals(bag?: Record<string, number> | null): number {
  if (!bag) return 0;
  let total = 0;
  for (const [k, v] of Object.entries(bag)) {
    if (
      !k.toLowerCase().endsWith('_amount') &&
      typeof v === 'number' &&
      Number.isFinite(v) &&
      v > 0
    ) {
      total += Math.floor(v);
    }
  }
  return total;
}

function readNumericBag(bag: unknown, floor = true): Record<string, number> | null {
  if (!isRecord(bag)) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(bag)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[COUNT_KEY_ALIASES[k] ?? k] = floor ? Math.floor(v) : v;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function extractSyncSummaryFacts(raw: unknown, providerKey?: string) {
  if (!isRecord(raw)) {
    return {
      counts: {} as Record<string, number>,
      sourceTotals: {} as Record<string, number>,
      hasExplicitBag: false,
      isQueued: true,
      isUnpersistedPreview: false,
      sliceIndex: null as number | null,
      estimatedSlices: null as number | null,
      quarantinedCount: 0,
      syncRunId: null as string | null,
      customProviderName: null as string | null,
    };
  }
  const u = isRecord(raw.data) ? { ...raw, ...raw.data } : raw;
  const list = Array.isArray(u.connections) ? u.connections.filter(isRecord) : [];
  const byKey = (c: Record<string, unknown>) =>
    String(c.provider ?? '').toLowerCase() === providerKey;
  const conn = isRecord(u.connection)
    ? u.connection
    : ((providerKey ? list.find(byKey) : null) ?? list[0] ?? null);
  const run = isRecord(u.run) ? u.run : conn && isRecord(conn.latest_run) ? conn.latest_run : null;
  const ca = isRecord(run?.cursor_after)
    ? run.cursor_after
    : isRecord(u.cursor_after)
      ? u.cursor_after
      : null;

  const statusText = String(run?.status ?? conn?.status ?? u.status ?? '').toLowerCase();
  const hasJob = typeof u.jobId === 'string' && Boolean(u.jobId.trim());
  const flaggedQueued =
    QUEUED_STATUSES.has(statusText.trim()) ||
    u.queued === true ||
    u.alreadyQueued === true ||
    u.hasMore === true ||
    u.has_more === true ||
    hasJob;

  const srcBag = [u.sourceTotals, u.source_totals, run?.source_totals, conn?.source_totals].find(
    isRecord,
  );
  const scalarTotal =
    typeof u.total === 'number' && Number.isFinite(u.total) && u.total >= 0
      ? { records: Math.floor(u.total) }
      : null;
  const sourceTotals = readNumericBag(srcBag, false) ?? scalarTotal ?? {};

  const syncedBag = [
    ...SUMMARY_BAG_KEYS.map((k) =>
      k === 'syncSummary' && isRecord(u[k]) && isRecord(u[k].synced) ? u[k].synced : u[k],
    ),
    ...SYNCED_RUN_KEYS.map((k) => run?.[k]),
    ...SYNCED_RUN_KEYS.map((k) => conn?.[k]),
  ].find(isRecord);

  const scalarSynced =
    typeof u.synced === 'number' && Number.isFinite(u.synced) && u.synced >= 0
      ? { records: Math.floor(u.synced) }
      : null;
  const direct = readNumericBag(
    Object.fromEntries(
      Object.entries(u).filter(([k]) => Boolean(COUNT_KEY_ALIASES[k] || DIRECT_COUNT_KEYS.has(k))),
    ),
  );

  const counts = (syncedBag ? readNumericBag(syncedBag) : null) ?? scalarSynced ?? direct ?? {};
  const hasExplicitBag = Boolean(syncedBag || scalarSynced || direct || run);
  const sliceIndex = optNum(u.sliceIndex, u.slice_index, ca?.slice_index);
  const estimatedSlices = optNum(u.estimatedSlices, u.estimated_slices, ca?.estimated_slices);
  const quarantinedCount =
    optNum(u.quarantinedCount, u.quarantined_count, ca?.quarantined_count) ??
    (Array.isArray(run?.errors) ? run.errors.length : 0);
  const syncRunId =
    typeof u.syncRunId === 'string' ? u.syncRunId : typeof run?.id === 'string' ? run.id : null;
  const customProviderName =
    typeof u.providerName === 'string' && u.providerName.trim() ? u.providerName.trim() : null;

  const isUnpersistedPreview =
    u.persisted === false ||
    statusText.trim() === 'validated_preview_only' ||
    (u.persisted === true && typeof u.persistedRowCount === 'number' && u.persistedRowCount === 0);

  return {
    counts,
    sourceTotals,
    hasExplicitBag: hasExplicitBag || isUnpersistedPreview,
    isQueued: isUnpersistedPreview ? false : flaggedQueued || !hasExplicitBag,
    isUnpersistedPreview,
    sliceIndex,
    estimatedSlices,
    quarantinedCount,
    syncRunId,
    customProviderName,
  };
}

export function formatConnectConfirmation(
  provider: string,
  syncSummary?: unknown,
): PhilConnectConfirmation {
  const key = provider.trim().toLowerCase();
  const facts = extractSyncSummaryFacts(syncSummary, key);
  const providerName =
    PROVIDER_LABELS[key] ??
    facts.customProviderName ??
    (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Provider');
  const destination = resolveConnectDestination(key);
  const nonZero = Object.entries(facts.counts).filter(
    ([k, value]) => !k.toLowerCase().endsWith('_amount') && value > 0,
  );
  const totalSynced = facts.isUnpersistedPreview
    ? 0
    : nonZero.reduce((sum, [, value]) => sum + value, 0);
  const totalSource = sumNonAmountTotals(facts.sourceTotals);

  let status: PhilConnectSyncStatus = 'queued';
  let summaryClause = 'Initial sync is queued (0 records synced yet, pending completion).';
  if (facts.isUnpersistedPreview) {
    status = 'empty';
    const message = `${providerName} export validated against the canonical schema (preview only, no rows written yet). [${destination.linkText}](${destination.href})`;
    return {
      provider: key,
      providerName,
      status,
      syncedCounts: {},
      totalSynced: 0,
      sourceTotals: facts.sourceTotals,
      totalSource,
      sliceIndex: facts.sliceIndex,
      estimatedSlices: facts.estimatedSlices,
      quarantinedCount: facts.quarantinedCount,
      syncRunId: facts.syncRunId,
      destination,
      message,
    };
  }
  if (!facts.isQueued && totalSynced > 0) {
    status = 'synced';
    const items = nonZero.map(([n, c]) => {
      const noun = c === 1 && n.endsWith('s') && !n.endsWith('ss') ? n.slice(0, -1) : n;
      return `${c} ${noun.replace(/_/g, ' ')}`;
    });
    const joined =
      items.length < 3
        ? items.join(' and ') || '0 records'
        : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
    summaryClause = `Synced ${joined}.`;
  } else if (!facts.isQueued && facts.hasExplicitBag) {
    status = 'empty';
    summaryClause = 'Initial sync completed with 0 synced records.';
  } else if (totalSource > 0) {
    const pct = Math.min(100, Math.round((totalSynced / totalSource) * 100));
    summaryClause = `Porting in background (${totalSynced} / ${totalSource} records, ${pct}%).`;
  } else if (totalSynced > 0) {
    summaryClause = `Porting in background (${totalSynced} records synced so far).`;
  }

  const message = `${providerName} connected. ${summaryClause} [${destination.linkText}](${destination.href})`;
  return {
    provider: key,
    providerName,
    status,
    syncedCounts: facts.counts,
    totalSynced,
    sourceTotals: facts.sourceTotals,
    totalSource,
    sliceIndex: facts.sliceIndex,
    estimatedSlices: facts.estimatedSlices,
    quarantinedCount: facts.quarantinedCount,
    syncRunId: facts.syncRunId,
    destination,
    message,
  };
}

export function parseOAuthConnectReturn(
  search: string,
): { provider: string; summary?: Record<string, unknown> } | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const provider =
    (params.get('qb_connected') && 'quickbooks') ||
    (params.get('hubspot_connected') && 'hubspot') ||
    (params.get('stripe_connected') && 'stripe') ||
    (params.get('sf_connected') && 'salesforce') ||
    params.get('connected');
  const normalized = provider?.trim().toLowerCase();
  if (!normalized) return null;

  const synced: Record<string, number> = {};
  for (const key of DIRECT_COUNT_KEYS) {
    const raw = params.get(key);
    const parsed = raw !== null && raw.trim() !== '' ? Number(raw) : Number.NaN;
    if (Number.isFinite(parsed) && parsed >= 0) synced[key] = Math.floor(parsed);
  }
  const statusParam = params.get('sync_status') ?? params.get('status');
  const summary: Record<string, unknown> = {};
  if (Object.keys(synced).length > 0) summary.synced = synced;
  if (statusParam) summary.status = statusParam;
  return Object.keys(summary).length > 0
    ? { provider: normalized, summary }
    : { provider: normalized };
}

export const hasSyncSummaryPayload = (d: unknown): boolean =>
  isRecord(d) &&
  (SUMMARY_BAG_KEYS.some((k) => isRecord(d[k])) ||
    isRecord(d.run) ||
    d.queued === true ||
    typeof d.jobId === 'string');

export const hasLiveConnectorData = (d: unknown, providerKey?: string): boolean => {
  if (!isRecord(d)) return false;
  if (isRecord(d.connection) || isRecord(d.run) || hasSyncSummaryPayload(d)) return true;
  if (Array.isArray(d.connections)) {
    const matches = d.connections.filter(isRecord);
    if (!providerKey) return matches.length > 0;
    return matches.some((c) => String(c.provider ?? '').toLowerCase() === providerKey);
  }
  return false;
};
