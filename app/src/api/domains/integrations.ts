import api from '@api/client';
import type { ConnectorVaultReadinessFields } from './connectorVaultApi';
export type * from './connectorVaultApi';

type Bag = Record<string, unknown>;
type NumMap = Record<string, number>;
type CaptureSrc = 'aside_browser' | 'api_probe';
type LiveCap = 'oauth_live' | 'link_live' | 'api_key_live' | 'rest_api_key';
type IntakeCap = 'intake_profile_live' | 'guided_intake' | 'blocked';
export type ConnectorOperationalCapability = LiveCap | IntakeCap;
export type ConnectorCustodyMode = 'mirrored' | 'adopted';

export interface ConnectorStatusEntry {
  provider: string;
  status: string;
  lastSyncedAt: string | null;
  errorCount: number;
  warningCount: number;
  connected: boolean;
}

type ReadyExtra = {
  operationalMode: ConnectorOperationalCapability;
  reauthRequired: boolean;
  errorMessage: string | null;
  syncedCounts: NumMap;
  sourceTotals?: NumMap;
  syncRunId?: string | null;
  syncRunStatus?: string | null;
  sliceIndex?: number | null;
  estimatedSlices?: number | null;
  quarantinedCount?: number;
  reconciledAmount?: number | null;
  custody?: ConnectorCustodyMode | null;
  blockedReason: string | null;
};

export type ConnectorReadinessEntry = ConnectorStatusEntry &
  ReadyExtra &
  ConnectorVaultReadinessFields;
export type ConnectorReadinessResponse = {
  connectors: ConnectorReadinessEntry[];
  byProvider: Record<string, ConnectorReadinessEntry>;
  source: 'edge' | 'fallback';
};
export interface ConnectorWriteParams {
  nonprofitId: string;
  provider: string;
  operation: string;
  payload: Bag;
  idempotencyKey?: string | null;
}
export type ModelIntakePreviewParams = {
  nonprofitId: string;
  headers: string[];
  rows?: Bag[];
  profileKey?: string;
  domain?: string;
  proposedProfile?: Bag;
  captureSource?: CaptureSrc;
};
export type CommitCanonicalIntakeParams = {
  nonprofitId: string;
  headers: string[];
  rows: Bag[];
  provider?: string;
  profileKey?: string;
  domain?: string;
  profile?: Bag;
  custody?: ConnectorCustodyMode;
  sliceIndex?: number;
  totalSlices?: number;
  syncRunId?: string | null;
};
export type SynthesizeConnectorSpecParams = {
  nonprofitId: string;
  provider: string;
  candidateSpec?: Bag;
  samplePayload?: unknown;
  captureSource?: CaptureSrc;
  baseUrl?: string;
};

const MODE_SPEC =
  'link_live:link,plaid,stripe|oauth_live:oauth,sync,live,quickbooks,salesforce,blackbaud,financialedge,hubspot|api_key_live:api_key,bloomerang,donorperfect,kindful,neoncrm,littlegreenlight,lgl,monday|rest_api_key:donorbox,ramp,brex,givebutter,givebutter-crm,givebutter_crm,zeffy,submittable,eventbrite,mailerlite,jotform|intake_profile_live:adp,apricot,candid,paypal,spreadsheet,keela,square,xero,gusto,instrumentl|guided_intake:import';
const CLIENT_MODES: Record<string, ConnectorOperationalCapability> = {};
for (const [m, ks] of MODE_SPEC.split('|').map((g) => g.split(':')))
  for (const k of [m, ...ks.split(',')]) CLIENT_MODES[k] = m as ConnectorOperationalCapability;
export const resolveClientOperationalMode = (p: string): ConnectorOperationalCapability =>
  CLIENT_MODES[p.trim().toLowerCase()] ?? 'guided_intake';

const invoke = (action: string, p: Bag = {}) => api.invoke('integration-api', { action, ...p });
// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps readiness and legacy status queries out of eager api.js.
const helpers = () => import('./integrationsHelpers');
const legacyConn = async (nonprofitId: string, provider: string, table: string, select: string) => {
  const res = await invoke('get-connector-status', { nonprofitId, provider });
  if (res.data?.connection) return { data: [res.data.connection], error: res.error || null };
  return api.list(table, { nonprofit_id: nonprofitId, is_active: true }, { select, limit: 1 });
};
const withAuthUrl = async (p: ReturnType<typeof invoke>) => {
  const r = await p;
  if (r?.data?.url && !r.data.authUrl) r.data = { ...r.data, authUrl: r.data.url };
  return r;
};
const lglCall = async (a: string, p: Bag) => {
  const r = await invoke(a, p);
  if (r.error) throw new Error(String(r.error));
  return r.data;
};

export const integrationsApi = {
  connectProvider: (p: Bag) => invoke('connect-provider', p),
  completeProviderAuth: (p: Bag) => invoke('complete-provider-auth', p),
  getConnectorStatus: (nonprofitId: string, provider?: string) =>
    invoke('get-connector-status', { nonprofitId, ...(provider ? { provider } : {}) }),
  getNormalizedConnectorStatus: (nonprofitId: string): Promise<ConnectorStatusEntry[]> =>
    helpers().then((m) => m.getNormalizedStatusImpl(nonprofitId)),
  getConnectorReadiness: (id: string): Promise<ConnectorReadinessResponse> =>
    helpers().then((m) =>
      m.loadConnectorReadinessImpl(
        id,
        integrationsApi.getNormalizedConnectorStatus,
        integrationsApi.listConnectorRows,
      ),
    ),
  syncConnector: (p: Bag) => invoke('sync-connector', p),
  setConnectorCustody: (nonprofitId: string, provider: string, custody: ConnectorCustodyMode) =>
    helpers().then((m) => m.setConnectorCustodyImpl(nonprofitId, provider, custody)),
  disconnectProvider: (p: Bag) => invoke('disconnect-provider', p),
  discoverConnectorSchema: (p: Bag) => invoke('discover-connector-schema', p),
  listConnectorRows: (nonprofitId: string) =>
    api.query('integration_connectors', (q) =>
      q
        .select('provider, status, last_synced_at, error_message')
        .eq('nonprofit_id', nonprofitId)
        .limit(50),
    ),
  saveFieldMappings: (p: Bag) => invoke('save-field-mappings', p),
  planConnectorWrite: (p: ConnectorWriteParams) =>
    invoke('push-connector-record', { ...p, confirm: false }),
  commitConnectorWrite: (p: ConnectorWriteParams) =>
    invoke('push-connector-record', { ...p, confirm: true }),
  previewModelIntake: (p: ModelIntakePreviewParams) => invoke('preview-model-intake', { ...p }),
  commitCanonicalIntake: (p: CommitCanonicalIntakeParams) =>
    invoke('commit-canonical-intake', { ...p, confirm: true }),
  previewConnectorSpecSynthesis: (p: SynthesizeConnectorSpecParams) =>
    invoke('synthesize-connector-spec', { ...p, confirm: false }),
  confirmConnectorSpecSynthesis: (p: SynthesizeConnectorSpecParams) =>
    invoke('synthesize-connector-spec', { ...p, confirm: true }),
  quickbooksAuth: (p: Bag) => withAuthUrl(invoke('quickbooks-auth', p)),
  quickbooksCallback: (p: Bag) => {
    let sid: string | null = null;
    try {
      if (typeof p.state === 'string' && p.state) sid = JSON.parse(p.state)?.nonprofit_id || null;
    } catch {
      /* ignore */
    }
    const nonprofitId = p.nonprofitId || sid;
    return invoke('quickbooks-callback', { ...p, ...(nonprofitId ? { nonprofitId } : {}) });
  },
  quickbooksSync: (p: Bag) => invoke('quickbooks-sync', p),
  getQuickBooksConnection: (nonprofitId: string) =>
    legacyConn(
      nonprofitId,
      'quickbooks',
      'qb_connections',
      'id, nonprofit_id, realm_id, company_name, environment, is_active, last_synced_at, sync_error, created_at, updated_at, created_by',
    ),
  salesforceAuth: (p: Bag) => withAuthUrl(invoke('salesforce-auth', p)),
  salesforceCallback: (p: Bag) => invoke('salesforce-callback', p),
  salesforceSync: (p: Bag) => invoke('salesforce-sync', p),
  getSalesforceConnection: (nonprofitId: string) =>
    legacyConn(
      nonprofitId,
      'salesforce',
      'sf_connections',
      'id, org_name, last_synced_at, total_donations_synced',
    ),
  lglConnect: (nonprofitId: string, apiKey: string) =>
    lglCall('lgl-connect', { nonprofitId, apiKey }).then((d) => d?.connection || d),
  lglSync: (p: Bag) => invoke('lgl-sync', p),
  lglDryRun: (nonprofitId: string) => invoke('lgl-sync', { nonprofitId, dryRun: true }),
  getLglConnection: (nonprofitId: string) =>
    lglCall('lgl-status', { nonprofitId }).then((d) => ({
      data: d?.connection ? [d.connection] : [],
      error: null,
    })),
  lglDisconnect: (nonprofitId: string) =>
    lglCall('lgl-disconnect', { nonprofitId }).then(() => ({ success: true })),
  syncToAccounting: (p: Bag) => invoke('sync-to-accounting', p),
  checkAllStatuses: (nonprofitId: string) =>
    helpers().then((m) => m.checkAllStatusesImpl(nonprofitId)),
};

export default integrationsApi;
