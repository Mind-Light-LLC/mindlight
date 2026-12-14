import api from '@api/client';
import type {
  ConnectorCustodyMode,
  ConnectorOperationalCapability,
  ConnectorReadinessEntry,
  ConnectorReadinessResponse,
  ConnectorStatusEntry,
} from './integrations';

type Bag = Record<string, unknown>;
type NumMap = Record<string, number>;

const invoke = (action: string, p: Bag = {}) => api.invoke('integration-api', { action, ...p });
const isBag = (v: unknown): v is Bag => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const str = (...vs: unknown[]): string | null =>
  (vs.find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? '').trim() || null;
const num = (...vs: unknown[]): number | null =>
  vs.find((v): v is number => typeof v === 'number' && Number.isFinite(v)) ?? null;
const nums = (floor: boolean, ...vs: unknown[]): NumMap => {
  const out: NumMap = {};
  for (const [k, v] of Object.entries(vs.find(isBag) ?? {}))
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = floor ? Math.floor(v) : v;
  return out;
};

const lastSynced = (c?: Bag | null) =>
  str(c?.lastSyncedAt, c?.last_synced_at) ||
  (isBag(c?.latest_run) ? str(c.latest_run.finished_at, c.latest_run.started_at) : null);

export const normEntry = (c: Bag, provider: string, status: string): ConnectorStatusEntry => ({
  provider,
  status,
  lastSyncedAt: lastSynced(c),
  errorCount: Number(c.errorCount ?? c.latest_error_count) || 0,
  warningCount: Number(c.warningCount ?? c.latest_warning_count) || 0,
  connected:
    typeof c.connected === 'boolean'
      ? c.connected
      : c.is_enabled !== false && /^(connected|syncing|degraded)$/.test(status),
});

const OAUTH_RE = /^(plaid|quickbooks|stripe|salesforce|blackbaud|financialedge|hubspot|mailchimp)$/;
const BAD_ST = /^(error|reauth_required|expired)$/;
const MODE_SPEC =
  'link_live:link,plaid,stripe|oauth_live:oauth,sync,live,quickbooks,salesforce,blackbaud,financialedge,hubspot|api_key_live:api_key,bloomerang,donorperfect,kindful,neoncrm,littlegreenlight,lgl,monday|rest_api_key:donorbox,ramp,brex,givebutter,givebutter-crm,givebutter_crm,zeffy,submittable,eventbrite,mailerlite,jotform|intake_profile_live:adp,apricot,candid,paypal,spreadsheet,keela,square,xero,gusto,instrumentl|guided_intake:import';
export const CLIENT_MODES: Record<string, ConnectorOperationalCapability> = {};
for (const [m, ks] of MODE_SPEC.split('|').map((g) => g.split(':')))
  for (const k of [m, ...ks.split(',')]) CLIENT_MODES[k] = m as ConnectorOperationalCapability;

const ALIASES: Record<string, string[]> = {
  lgl: ['littlegreenlight'],
  littlegreenlight: ['lgl'],
  givebutter: ['givebutter-crm'],
  'givebutter-crm': ['givebutter'],
  givebutter_crm: ['givebutter', 'givebutter-crm'],
  fenxt: ['financialedge'],
  financial_edge: ['financialedge'],
};

const packReadiness = (arr: unknown[], source: 'edge' | 'fallback'): ConnectorReadinessResponse => {
  const connectors: ConnectorReadinessEntry[] = [];
  for (const raw of arr) {
    const p = isBag(raw) ? str(raw.provider, raw.key, raw.slug)?.toLowerCase() : null;
    if (!isBag(raw) || !p) continue;
    const st = (str(raw.status) ?? 'disconnected').toLowerCase();
    const m = (str(raw.operationalMode, raw.capability, raw.mode) ?? '').toLowerCase();
    const rs = (str(raw.readinessStatus) ?? '').toLowerCase();
    const blk = Boolean(
      raw.blocked ||
      raw.configured === false ||
      m === 'blocked' ||
      (OAUTH_RE.test(p) && Boolean(rs) && rs !== 'live'),
    );
    const lr = isBag(raw.latest_run) ? raw.latest_run : null;
    const ca = isBag(lr?.cursor_after) ? lr.cursor_after : null;
    const r0 = blk && Array.isArray(raw.reasons) ? str(raw.reasons[0]) : null;
    const e: ConnectorReadinessEntry = {
      ...normEntry(raw, p, st),
      operationalMode: blk ? 'blocked' : (CLIENT_MODES[m] ?? CLIENT_MODES[p] ?? 'guided_intake'),
      reauthRequired: Boolean(raw.reauthRequired || raw.reauth_required || BAD_ST.test(st)),
      syncedCounts: nums(true, raw.syncedCounts, raw.synced_counts, lr?.synced_totals),
      sourceTotals: nums(false, raw.sourceTotals, raw.source_totals, lr?.source_totals),
      syncRunId: str(raw.syncRunId, raw.sync_run_id, lr?.id),
      syncRunStatus: str(raw.syncRunStatus, raw.sync_run_status, lr?.status),
      sliceIndex: num(raw.sliceIndex, raw.slice_index, ca?.slice_index),
      estimatedSlices: num(raw.estimatedSlices, raw.estimated_slices, ca?.estimated_slices),
      quarantinedCount:
        num(raw.quarantinedCount, raw.quarantined_count, ca?.quarantined_count) ??
        (Array.isArray(lr?.errors) ? lr.errors.length : 0),
      reconciledAmount: num(raw.reconciledAmount, raw.reconciled_amount, ca?.reconciled_amount),
      errorMessage: str(raw.errorMessage, raw.error_message),
      blockedReason: str(raw.blockedReason, raw.blocked_reason, r0),
    };
    const cm = str(raw.custody, raw.custodyMode, raw.custody_mode)?.toLowerCase();
    if (cm === 'mirrored' || cm === 'adopted') e.custody = cm;
    const kh = str(raw.keyHint, raw.key_hint);
    const ka = str(raw.keyAddedAt, raw.key_added_at);
    const kb = str(raw.keyAddedBy, raw.key_added_by);
    const lv = str(raw.lastVerifiedAt, raw.last_verified_at);
    const vr = str(raw.verificationReason, raw.verification_reason);
    const ah = str(raw.allowedHost, raw.allowed_host);
    if (kh) e.keyHint = kh;
    if (ka) e.keyAddedAt = ka;
    if (kb) e.keyAddedBy = kb;
    if (lv) e.lastVerifiedAt = lv;
    if (vr) e.verificationReason = vr;
    if (ah) e.allowedHost = ah;
    const vs = str(raw.verificationState, raw.verification_state);
    if (vs === 'verified' || vs === 'failed' || vs === 'untested') e.verificationState = vs;
    connectors.push(e);
  }
  connectors.sort((a, b) => a.provider.localeCompare(b.provider));
  const byProvider: Record<string, ConnectorReadinessEntry> = {};
  for (const e of connectors)
    for (const k of [e.provider, ...(ALIASES[e.provider] ?? [])])
      byProvider[k] ??= { ...e, provider: k };
  return { connectors, byProvider, source };
};

const mergeRows = (rows: unknown[], seed?: Bag | null): Bag[] => {
  const m: Record<string, Bag> = {};
  for (const [k, v] of Object.entries(seed ?? {}))
    if (isBag(v)) m[k.toLowerCase()] = { provider: k.toLowerCase(), ...v };
  for (const r of rows) {
    const k = isBag(r) ? str(r.provider, r.key, r.slug)?.toLowerCase() : null;
    if (isBag(r) && k) m[k] = { ...m[k], ...r, provider: k };
  }
  return Object.values(m);
};

const MIRROR_CUSTODY_PROVIDERS = new Set(
  'quickbooks,plaid,stripe,ramp,brex,financialedge,xero,netsuite,adp,gusto,billcom,expensify,square,paypal'.split(
    ',',
  ),
);

export function resolveDefaultConnectorCustody(provider: string): ConnectorCustodyMode {
  const key = provider.trim().toLowerCase();
  return MIRROR_CUSTODY_PROVIDERS.has(key) ? 'mirrored' : 'adopted';
}

export async function setConnectorCustodyImpl(
  nonprofitId: string,
  provider: string,
  custody: ConnectorCustodyMode,
) {
  return invoke('set-connector-custody', {
    nonprofitId,
    provider: provider.trim().toLowerCase(),
    custody,
  });
}

export function buildUniversalChunkedSyncRequest(
  nonprofitId: string,
  provider: string,
  options?: { custody?: ConnectorCustodyMode | null; extra?: Bag },
): Bag {
  const key = provider.trim().toLowerCase();
  const custody = options?.custody ?? resolveDefaultConnectorCustody(key);
  return {
    nonprofitId,
    provider: key,
    fullSync: true,
    chunked: true,
    custody,
    ...(options?.extra ?? {}),
  };
}

export async function getNormalizedStatusImpl(
  nonprofitId: string,
): Promise<ConnectorStatusEntry[]> {
  const r = await invoke('get-connector-status', { nonprofitId });
  return ((r?.data?.connections || []) as Bag[])
    .filter((c) => c?.provider)
    .map((c) => normEntry(c, String(c.provider), String(c.status || 'unknown')))
    .sort((a, b) => a.provider.localeCompare(b.provider));
}

export async function loadConnectorReadinessImpl(
  id: string,
  getNorm: (id: string) => Promise<ConnectorStatusEntry[]>,
  listRows: (id: string) => Promise<unknown>,
): Promise<ConnectorReadinessResponse> {
  if (!id?.trim()) return packReadiness([], 'fallback');
  const res = await invoke('list-connector-readiness', { nonprofitId: id }).catch(() => null);
  const d = isBag(res?.data) ? res.data : null;
  const list = d ? (d.connectors ?? d.readiness ?? d.connections) : res?.data;
  const caps = isBag(d?.capabilities) ? d.capabilities : null;
  if (res && !res.error && (Array.isArray(list) || caps))
    return packReadiness(mergeRows(Array.isArray(list) ? list : [], caps), 'edge');
  const [norm, rv] = await Promise.all([
    getNorm(id).catch(() => []),
    listRows(id).catch(() => null),
  ]);
  const rows = Array.isArray(rv) ? rv : isBag(rv) && Array.isArray(rv.data) ? rv.data : [];
  return packReadiness(mergeRows([...rows, ...norm]), 'fallback');
}

const SF_COLS = 'id, org_name, last_synced_at, total_donations_synced';
const LGL_COLS = 'id, account_name, last_synced_at, total_gifts_synced, total_constituents_synced';

export async function checkAllStatusesImpl(nonprofitId: string) {
  const sb = api.supabase;
  const [connRes, plaidRes, qbRes, stripeRes, sfRes, lglRes, socialRes] = await api.batch([
    invoke('get-connector-status', { nonprofitId }),
    sb
      .from('plaid_connections')
      .select('id, last_sync_at, transactions_last_synced_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('status', 'active')
      .limit(1),
    sb
      .from('qb_connections')
      .select('id, company_name, last_synced_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('is_active', true)
      .limit(1),
    sb
      .from('nonprofits')
      .select('stripe_account_id, charges_enabled')
      .eq('id', nonprofitId)
      .single(),
    sb
      .from('sf_connections')
      .select(SF_COLS)
      .eq('nonprofit_id', nonprofitId)
      .eq('is_active', true)
      .limit(1),
    sb
      .from('lgl_connections')
      .select(LGL_COLS)
      .eq('nonprofit_id', nonprofitId)
      .eq('is_active', true)
      .limit(1),
    sb
      .from('social_connections')
      .select('id, platform, platform_username, connection_status')
      .eq('nonprofit_id', nonprofitId)
      .eq('is_active', true),
  ]);
  const connections: Bag[] = connRes.data?.connections || [];
  const cm = Object.fromEntries(connections.map((c) => [c.provider, c]));
  const leg = (c: Bag | undefined, r: { data?: Bag[] | null }) => {
    const d = r.data?.[0] || null;
    return {
      connected: c ? c.is_enabled !== false && c.status !== 'disconnected' : !!d,
      details: !c
        ? d
        : {
            ...d,
            ...c,
            legacy_details: d,
            account_metadata: c.account_metadata || d,
            last_synced_at: lastSynced(c) || d?.last_synced_at || null,
          },
    };
  };
  const s = socialRes.data || [];
  const st = stripeRes.data;
  return {
    plaid: { connected: !!plaidRes.data?.length, details: plaidRes.data?.[0] || null },
    quickbooks: leg(cm.quickbooks, qbRes),
    stripe: { connected: !!st?.stripe_account_id, chargesEnabled: !!st?.charges_enabled },
    salesforce: leg(cm.salesforce, sfRes),
    littleGreenLight: leg(cm.littlegreenlight, lglRes),
    social: { connected: s.length > 0, count: s.length, platforms: s.map((x) => x.platform) },
    connectorMeta: cm,
    connections,
  };
}
