import { useState, useEffect, useCallback, useRef, type MouseEvent } from 'react';
import { integrationsApi, financialsApi } from '@api';
import { useConnectLauncher } from '../../../integrations/connect-host/useConnectLauncher';
import { API_KEY_PROVIDER_KEYS } from '../../../integrations/apiKeyProviders';

interface IntegrationStatuses {
  plaid?: boolean;
  quickbooks?: boolean;
  stripe?: boolean;
  salesforce?: boolean;
  littlegreenlight?: boolean;
  _sfMeta?: unknown;
  _connectorMeta?: Record<string, unknown>;
  _lastSyncedAt?: Record<string, unknown>;
  [key: string]: unknown;
}

interface IntegrationConnectorMeta {
  is_enabled?: boolean;
  status?: string;
  last_synced_at?: string | null;
  latest_run?: {
    finished_at?: string | null;
    started_at?: string | null;
  };
}

interface IntegrationStatusSnapshot {
  nonprofitId: string | null | undefined;
  statuses: IntegrationStatuses;
}

interface ProviderSyncState {
  syncing: ReadonlySet<string>;
  errors: Partial<Record<string, string>>;
}

const syncErrorMessage = (error: unknown): string => {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error && typeof error === 'object' && 'message' in error) {
    if (typeof error.message === 'string' && error.message.trim()) return error.message.trim();
  }
  return 'Could not complete the sync.';
};

export const useIntegrationsLogic = (nonprofitId: string | undefined | null) => {
  const [statusSnapshot, setStatusSnapshot] = useState<IntegrationStatusSnapshot>({
    nonprofitId,
    statuses: {},
  });
  const statuses: IntegrationStatuses =
    statusSnapshot.nonprofitId === nonprofitId ? statusSnapshot.statuses : {};
  const activeNonprofitId = useRef(nonprofitId);
  const statusRequest = useRef(0);
  const [showWorkflows, setShowWorkflows] = useState(false);
  const [filter, setFilter] = useState('');
  const [syncState, setSyncState] = useState<Record<string, ProviderSyncState>>({});
  const syncing = syncState[nonprofitId ?? '']?.syncing ?? new Set<string>();
  const syncErrors = syncState[nonprofitId ?? '']?.errors ?? {};
  const inFlight = useRef(new Set<string>());
  const [hoveredKey, setHoveredKey] = useState(null);
  const [expandedKey, setExpandedKey] = useState(null);
  const [activeCat, setActiveCat] = useState(null);

  const fetchStatuses = useCallback(async () => {
    if (!nonprofitId || activeNonprofitId.current !== nonprofitId) return;
    const requestId = ++statusRequest.current;
    const isCurrent = () =>
      activeNonprofitId.current === nonprofitId && statusRequest.current === requestId;
    try {
      const result = await integrationsApi.checkAllStatuses(nonprofitId);
      if (!isCurrent()) return;
      const connectorMeta: Record<string, IntegrationConnectorMeta> = result.connectorMeta || {};
      const providerStatuses = Object.fromEntries(
        Object.entries(connectorMeta).map(([provider, connector]) => [
          provider,
          connector?.is_enabled !== false && connector?.status !== 'disconnected',
        ]),
      );
      const connectorLastSyncedAt = Object.fromEntries(
        Object.entries(connectorMeta).map(([provider, connector]) => [
          provider,
          connector?.last_synced_at ||
            connector?.latest_run?.finished_at ||
            connector?.latest_run?.started_at ||
            null,
        ]),
      );

      const nextStatuses: IntegrationStatuses = {
        ...providerStatuses,
        plaid: result.plaid.connected,
        quickbooks: result.quickbooks.connected,
        stripe: result.stripe.connected && result.stripe.chargesEnabled,
        salesforce: result.salesforce.connected,
        _sfMeta: result.salesforce.details,
        littlegreenlight: result.littleGreenLight.connected,
        _connectorMeta: connectorMeta,
        // Track last synced timestamps for LIVE vs CONNECTED logic
        _lastSyncedAt: {
          ...connectorLastSyncedAt,
          plaid:
            result.plaid.details?.transactions_last_synced_at ||
            result.plaid.details?.last_sync_at ||
            null,
          quickbooks: result.quickbooks.details?.last_synced_at || null,
          salesforce: result.salesforce.details?.last_synced_at || null,
          littlegreenlight: result.littleGreenLight.details?.last_synced_at || null,
          // Stripe is always considered "live" if connected
          stripe: result.stripe.connected ? 'always' : null,
        },
      };
      setStatusSnapshot({ nonprofitId, statuses: nextStatuses });
    } catch (e) {
      if (isCurrent()) console.error('[IntegrationsLogic] fetchStatuses failed:', e);
    }
  }, [nonprofitId]);

  useEffect(() => {
    activeNonprofitId.current = nonprofitId;
    statusRequest.current += 1;
    setStatusSnapshot({ nonprofitId, statuses: {} });
    void fetchStatuses();
    return () => {
      activeNonprofitId.current = null;
      statusRequest.current += 1;
    };
  }, [fetchStatuses, nonprofitId]);

  // The connect switch and its two modals live in useConnectLauncher, shared with
  // PhilConnectHost. The listener for Phil's launch event deliberately does NOT
  // live here any more: it was mounted inside this tab, so Phil's connect button
  // was a silent no-op whenever the tab was not on screen.
  const {
    connect: handleConnect,
    confirmConnection,
    showPlaid,
    setShowPlaid,
    showLgl,
    setShowLgl,
    apiKeyProvider,
    setApiKeyProvider,
    connectingStripe,
  } = useConnectLauncher(nonprofitId);

  const handleSync = async (e: Pick<MouseEvent, 'stopPropagation'>, key: string) => {
    e.stopPropagation();
    if (!nonprofitId) return;
    const requestKey = JSON.stringify([nonprofitId, key]);
    if (inFlight.current.has(requestKey)) return;
    inFlight.current.add(requestKey);
    const updateSync = (pending: boolean, error?: string) => {
      setSyncState((current) => {
        const previous = current[nonprofitId];
        const nextPending = new Set(previous?.syncing);
        if (pending) nextPending.add(key);
        else nextPending.delete(key);
        return {
          ...current,
          [nonprofitId]: {
            syncing: nextPending,
            errors: { ...previous?.errors, [key]: error },
          },
        };
      });
    };
    updateSync(true);
    let syncError: string | undefined;
    try {
      if (key === 'salesforce') {
        const { error } = await integrationsApi.salesforceSync({ nonprofitId, fullSync: false });
        if (error) throw error;
      } else if (key === 'quickbooks') {
        const { error } = await integrationsApi.quickbooksSync({ nonprofitId, fullSync: false });
        if (error) throw error;
      } else if (key === 'plaid') {
        const { error } = await financialsApi.plaidSyncTransactions({ nonprofitId });
        if (error) throw error;
      } else if (key === 'littlegreenlight') {
        const result = await integrationsApi.lglSync({ nonprofitId, fullSync: false });
        if (result.error) throw new Error(result.error);
      } else {
        // Generic route for API-key providers, SpecDrivenAdapter catalog rows,
        // and dynamically synthesized ConnectorSpecs.
        const { error } = await integrationsApi.syncConnector({
          nonprofitId,
          provider: key,
          fullSync: false,
        });
        if (error) throw error;
      }
      fetchStatuses();
    } catch (err) {
      syncError = syncErrorMessage(err);
    } finally {
      inFlight.current.delete(requestKey);
      updateSync(false, syncError);
    }
  };

  // Opens the reconnect/re-key modal for an integration. Re-keying is the same
  // form as first connect: the adapter upserts the connector row, so pasting a
  // rotated key replaces the stored one rather than creating a second connector.
  const handleReconnect = (key) => {
    if (key === 'littlegreenlight') {
      setShowLgl(true);
      return;
    }
    if (API_KEY_PROVIDER_KEYS.includes(key)) {
      setApiKeyProvider(key);
    }
  };

  return {
    statuses,
    fetchStatuses,
    showPlaid,
    setShowPlaid,
    showWorkflows,
    setShowWorkflows,
    showLgl,
    setShowLgl,
    apiKeyProvider,
    setApiKeyProvider,
    filter,
    setFilter,
    syncing,
    syncErrors,
    hoveredKey,
    setHoveredKey,
    expandedKey,
    setExpandedKey,
    activeCat,
    setActiveCat,
    connectingStripe,
    confirmConnection,
    handleConnect,
    handleSync,
    handleReconnect,
  };
};
