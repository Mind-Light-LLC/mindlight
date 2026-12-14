import { integrationsApi } from '@api';
import api from '@api/client';
import type {
  ConnectorReadinessEntry,
  ConnectorReadinessResponse,
  ConnectorVaultSummaryResponse,
} from '@api/domains/integrations';
import { checkConnectionHealth, resetCircuitBreaker } from '@lib/connectionResilience';
import { PREVIEW_NONPROFIT_ID } from './connectorFlowPreviewFixtures';

const SYNCED_BY_PROVIDER: Record<string, Record<string, number>> = {
  quickbooks: { accounts: 28, transactions: 384 },
  plaid: { transactions: 196 },
  bloomerang: { constituents: 112, gifts: 245 },
  keela: { contacts: 3, donations: 3 },
  monday: { boards: 4, items: 148 },
  submittable: { grants: 9 },
};

function makeReadinessEntry(
  provider: string,
  connected: boolean,
  mode: ConnectorReadinessEntry['operationalMode'],
  custody: 'mirrored' | 'adopted',
): ConnectorReadinessEntry {
  return {
    provider,
    status: connected ? 'connected' : 'disconnected',
    lastSyncedAt: connected ? '2026-12-07T15:38:00.000Z' : null,
    errorCount: 0,
    warningCount: 0,
    connected,
    operationalMode: mode,
    reauthRequired: false,
    errorMessage: null,
    syncedCounts: connected ? (SYNCED_BY_PROVIDER[provider] ?? { records: 24 }) : {},
    custody,
    blockedReason: null,
    verificationState: connected ? 'verified' : 'untested',
    keyHint: connected ? '•••• 4f9a' : null,
  };
}

const VAULT_SUMMARY_FIXTURE: ConnectorVaultSummaryResponse = {
  airgapStatement:
    'Credentials stay encrypted with AES-256-GCM inside integration_credentials. Phil never receives raw tokens or passwords in model prompts; Phil only queries local synced Postgres rows.',
  items: [
    {
      connectorId: 'conn-qb-preview',
      provider: 'quickbooks',
      authType: 'oauth',
      status: 'connected',
      keyHint: 'OAuth Realm •••• 8821',
      keyAddedAt: '2026-11-20T18:10:00.000Z',
      keyAddedBy: 'amina@montereyyouth.org',
      lastVerifiedAt: '2026-12-07T15:38:00.000Z',
      verificationReason: 'HTTP 200 CDC incremental ledger check passed',
      allowedHost: 'quickbooks.api.intuit.com',
      lastSyncedAt: '2026-12-07T15:38:00.000Z',
      accessScope: 'read_only',
      syncIntervalMinutes: 15,
      verificationState: 'verified',
      whatPhilSees: {
        contactsCount: 0,
        donationsCount: 0,
        donationsTotalAmount: 0,
        grantsCount: 0,
        transactionsCount: 384,
        mappedFields: {
          chart_of_accounts: ['name', 'account_number', 'classification', 'fund_type'],
          financial_transactions: ['transaction_date', 'amount', 'vendor_name', 'fund_type'],
        },
        unmappedFields: { financial_transactions: ['private_tax_ssn'] },
        recentSamples: [
          'Dec 5 · County of Monterey ACH · +$25,000.00 (Youth Mental Health)',
          'Dec 4 · Bay Area Printing · -$1,840.00 (Program Services)',
        ],
      },
    },
    {
      connectorId: 'conn-bloom-preview',
      provider: 'bloomerang',
      authType: 'api_key',
      status: 'connected',
      keyHint: 'blm_live_•••• 4f9a',
      keyAddedAt: '2026-11-24T19:00:00.000Z',
      keyAddedBy: 'amina@montereyyouth.org',
      lastVerifiedAt: '2026-12-07T15:30:00.000Z',
      verificationReason: 'HTTP 200 constituent probe succeeded',
      allowedHost: 'api.bloomerang.co',
      lastSyncedAt: '2026-12-07T15:30:00.000Z',
      accessScope: 'read_only',
      syncIntervalMinutes: 15,
      verificationState: 'verified',
      whatPhilSees: {
        contactsCount: 112,
        donationsCount: 245,
        donationsTotalAmount: 184250,
        grantsCount: 0,
        transactionsCount: 0,
        mappedFields: {
          crm_contacts: ['first_name', 'last_name', 'total_given', 'gift_count'],
          donations: ['amount', 'received_date', 'fund', 'campaign'],
        },
        unmappedFields: { crm_contacts: ['custom_board_spouse_note'] },
        recentSamples: [
          'Dec 3 · Dr. Priya Nair · $5,000.00 (General Operating)',
          'Dec 1 · David Kim · $1,200.00 (Youth Housing)',
        ],
      },
    },
  ],
};

export function installConnectorFlowPreviewShim(connectedSet: ReadonlySet<string>): () => void {
  const origInvoke = api.invoke.bind(api);
  const origCheckAll = integrationsApi.checkAllStatuses;
  const origReadiness = integrationsApi.getConnectorReadiness;
  const origFetch = typeof window !== 'undefined' ? window.fetch.bind(window) : null;
  const active = new Set(connectedSet);

  if (origFetch) {
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('127.0.0.1:54321')) {
        return new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(input, init);
    }) as typeof window.fetch;
    resetCircuitBreaker();
    void checkConnectionHealth();
  }

  const buildReadiness = (): ConnectorReadinessResponse => {
    const entries: ConnectorReadinessEntry[] = [
      makeReadinessEntry('quickbooks', active.has('quickbooks'), 'oauth_live', 'mirrored'),
      makeReadinessEntry('plaid', active.has('plaid'), 'link_live', 'mirrored'),
      makeReadinessEntry('bloomerang', active.has('bloomerang'), 'api_key_live', 'adopted'),
      makeReadinessEntry('keela', active.has('keela'), 'intake_profile_live', 'adopted'),
      makeReadinessEntry('submittable', active.has('submittable'), 'rest_api_key', 'adopted'),
    ];
    return {
      connectors: entries,
      byProvider: Object.fromEntries(entries.map((e) => [e.provider, e])),
      source: 'edge',
    };
  };

  api.invoke = (async (fnName: string, payload?: Record<string, unknown>) => {
    if (fnName !== 'integration-api' || payload?.nonprofitId !== PREVIEW_NONPROFIT_ID) {
      return origInvoke(fnName, payload);
    }
    const action = String(payload.action ?? '');
    const provider = String(payload.provider ?? 'quickbooks').toLowerCase();
    if (action === 'quickbooks-auth' || action === 'salesforce-auth') {
      active.add(provider);
      return {
        data: {
          status: 'completed',
          synced: SYNCED_BY_PROVIDER[provider] ?? { transactions: 384, accounts: 28 },
          syncRunId: `run-${provider}-preview`,
        },
        error: null,
      };
    }
    if (action === 'connect-provider' || action === 'sync-connector') {
      active.add(provider);
      return {
        data: {
          connectorId: `conn-${provider}`,
          status: 'completed',
          synced: SYNCED_BY_PROVIDER[provider] ?? { constituents: 112, gifts: 245 },
          syncRunId: `run-${provider}-preview`,
        },
        error: null,
      };
    }
    if (action === 'get-connector-status') {
      const counts = SYNCED_BY_PROVIDER[provider] ?? { records: 42 };
      return {
        data: {
          connection: {
            provider,
            status: 'connected',
            is_enabled: true,
            last_synced_at: '2026-12-07T15:38:00.000Z',
            latest_run: { id: `run-${provider}`, status: 'completed', synced_totals: counts },
          },
        },
        error: null,
      };
    }
    if (action === 'preview-model-intake') {
      return {
        data: {
          matchedAuthoredProfile: true,
          profileLabel: 'Keela',
          matchedProfileKey: 'keela',
          provenance: 'canonical_profile',
          requiresHumanConfirmation: true,
          proposedProfile: {
            rules: [
              { sourceHeader: 'first_name', canonicalField: 'donor.first_name' },
              { sourceHeader: 'last_name', canonicalField: 'donor.last_name' },
              { sourceHeader: 'email', canonicalField: 'donor.email' },
              { sourceHeader: 'amount', canonicalField: 'transaction.amount' },
              { sourceHeader: 'received_date', canonicalField: 'transaction.received_at' },
              { sourceHeader: 'fund', canonicalField: 'transaction.fund' },
            ],
          },
          unmappedHeaders: ['internal_memo'],
        },
        error: null,
      };
    }
    if (action === 'commit-canonical-intake') {
      active.add(provider);
      const rows = Array.isArray(payload.rows) ? payload.rows.length : 3;
      return {
        data: {
          syncRunId: `run-${provider}-csv-1`,
          persisted: true,
          persistedRowCount: rows * 2,
          counts: { contacts: rows, donations: rows },
        },
        error: null,
      };
    }
    if (action === 'get-connector-vault-summary') {
      return { data: VAULT_SUMMARY_FIXTURE, error: null };
    }
    if (action === 'test-connector') {
      return {
        data: {
          provider,
          testedAt: new Date().toISOString(),
          operational: true,
          verificationState: 'verified',
          reason: 'Live read-only endpoint probe and Postgres provenance check passed.',
          steps: [
            { id: 'live_auth', label: 'Credential check', detail: 'HTTP 200 OK', passed: true },
            {
              id: 'schema_shape',
              label: 'Canonical mapping',
              detail: '0 drift signals',
              passed: true,
            },
            {
              id: 'db_persistence',
              label: 'Local Postgres read',
              detail: 'Verified',
              passed: true,
            },
          ],
        },
        error: null,
      };
    }
    return { data: { ok: true }, error: null };
  }) as typeof api.invoke;

  integrationsApi.getConnectorReadiness = async (id: string) =>
    id === PREVIEW_NONPROFIT_ID ? buildReadiness() : origReadiness(id);

  integrationsApi.checkAllStatuses = async (id: string) => {
    if (id !== PREVIEW_NONPROFIT_ID) return origCheckAll(id);
    const result: unknown = {
      plaid: { connected: active.has('plaid'), details: { last_sync_at: '2026-12-07T15:35:00Z' } },
      quickbooks: {
        connected: active.has('quickbooks'),
        details: { last_synced_at: '2026-12-07T15:38:00Z' },
      },
      stripe: { connected: false, chargesEnabled: false },
      salesforce: { connected: false, details: null },
      littleGreenLight: { connected: false, details: null },
      social: {},
      connections: [],
      connectorMeta: Object.fromEntries(
        [...active].map((k) => [
          k,
          { is_enabled: true, status: 'connected', last_synced_at: '2026-12-07T15:38:00Z' },
        ]),
      ),
    };
    return result as Awaited<ReturnType<typeof origCheckAll>>;
  };

  return () => {
    api.invoke = origInvoke;
    integrationsApi.getConnectorReadiness = origReadiness;
    integrationsApi.checkAllStatuses = origCheckAll;
    if (origFetch) window.fetch = origFetch;
  };
}
