import { api } from '@api/client';

export type ConnectorVerificationState = 'verified' | 'failed' | 'untested';
type VaultK =
  'keyHint' | 'keyAddedAt' | 'keyAddedBy' | 'lastVerifiedAt' | 'verificationReason' | 'allowedHost';
export type ConnectorVaultReadinessFields = Partial<Record<VaultK, string | null>> & {
  verificationState?: ConnectorVerificationState;
};
export type ConnectorTestStep = Record<'label' | 'detail', string> & {
  id: 'live_auth' | 'schema_shape' | 'db_persistence';
  passed: boolean;
};
export type ConnectorTestResult = Record<'provider' | 'testedAt' | 'reason', string> & {
  operational: boolean;
  verificationState: 'verified' | 'failed';
  steps: ConnectorTestStep[];
};
type PhilN =
  'contactsCount' | 'donationsCount' | 'donationsTotalAmount' | 'grantsCount' | 'transactionsCount';
export type ConnectorWhatPhilSees = Record<PhilN, number> &
  Record<'mappedFields' | 'unmappedFields', Record<string, string[]>> & { recentSamples: string[] };
export type ConnectorVaultItem = Record<
  'connectorId' | 'provider' | 'authType' | 'status',
  string
> &
  Record<VaultK | 'lastSyncedAt', string | null> & {
    accessScope: 'read_only';
    syncIntervalMinutes: number;
    verificationState: ConnectorVerificationState;
    whatPhilSees: ConnectorWhatPhilSees;
  };
export type ConnectorVaultSummaryResponse = {
  airgapStatement: string;
  items: ConnectorVaultItem[];
};
export type DisconnectConnectorResult = {
  success: boolean;
  provider: string;
  purgedCounts?: { donations: number; contacts: number; grants: number };
};

async function invokeVault<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await api.invoke('integration-api', { action, ...payload });
  if (error) throw error instanceof Error ? error : new Error(String(error));
  const msg =
    data && typeof data === 'object' ? (data as { error?: unknown }).error : 'Empty response.';
  if (typeof msg === 'string' && msg.trim()) throw new Error(msg);
  return data as T;
}

/** Edge-only Credential Vault and connector verification methods for integration-api. */
export const connectorVaultApi = {
  testConnector: (nonprofitId: string, provider: string) =>
    invokeVault<ConnectorTestResult>('test-connector', { nonprofitId, provider }),
  getConnectorVaultSummary: (nonprofitId: string, provider?: string) =>
    invokeVault<ConnectorVaultSummaryResponse>('get-connector-vault-summary', {
      nonprofitId,
      ...(provider ? { provider } : {}),
    }),
  disconnectWithOptions: (
    nonprofitId: string,
    provider: string,
    opts?: { purgeSyncedRecords?: boolean },
  ) =>
    invokeVault<DisconnectConnectorResult>('disconnect-provider', {
      nonprofitId,
      provider,
      purgeSyncedRecords: Boolean(opts?.purgeSyncedRecords),
    }),
};
