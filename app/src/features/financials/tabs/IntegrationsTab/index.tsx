import React from 'react';
import {
  CONNECTORS,
  connectorsByType,
  matchesConnectorQuery,
  type ConnectorSpec,
  type ConnectorType,
} from '@config/integrations/catalog';
import { useAuth } from '@contexts/AuthContext';
import { API_KEY_PROVIDER_KEYS } from '../../integrations/apiKeyProviders';
import { useIntegrationsLogic } from './hooks/useIntegrationsLogic';
import { ExpandedContent } from './components/integrations-detail-card/ExpandedContent';
import { ConnectorFinder } from './components/ConnectorFinder';
import { ConnectorTile } from './components/ConnectorTile';
import { BringAnything, openBringAnything } from './components/BringAnything';
import { IntegrationsTabModals } from './components/IntegrationsTabModals';
import { KeelaCsvImport } from '../../integrations/KeelaCsvImport';
import { vaultCss } from '../../integrations/connect-host/ConnectorVaultPanel';
import { toDetailItem } from './constants';

/**
 * Settings > Integrations.
 *
 * Reads the shared catalog (`@config/integrations`) rather than a private copy,
 * so the connector set here, the one Phil offers in its tool inventory, and the
 * one onboarding shows are the same list by construction.
 */
export type IntegrationsTabProps = {
  nonprofitId?: string | null;
  /** From org row when connector status map is still loading. */
  quickbooksConnected?: boolean;
  onLedgerConnectorsChange?: (next: { plaid: boolean; quickbooks: boolean }) => void;
};

const SYNCABLE = [
  'salesforce',
  'quickbooks',
  'plaid',
  'littlegreenlight',
  ...API_KEY_PROVIDER_KEYS,
];
const HAS_RECONNECT = ['littlegreenlight', ...API_KEY_PROVIDER_KEYS];

const IntegrationsTab = ({
  nonprofitId,
  quickbooksConnected: quickbooksFromOrg = false,
  onLedgerConnectorsChange,
}: IntegrationsTabProps) => {
  const { isAdmin } = useAuth();
  const {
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
    expandedKey,
    setExpandedKey,
    activeCat,
    setActiveCat,
    connectingStripe,
    confirmConnection,
    handleConnect,
    handleSync,
    handleReconnect,
  } = useIntegrationsLogic(nonprofitId);
  const [bridgeOpen, setBridgeOpen] = React.useState(false);
  const [bridgeSpec, setBridgeSpec] = React.useState<ConnectorSpec | null>(null);
  const syncableKeys = React.useMemo(() => {
    const metaKeys = Object.keys(statuses?._connectorMeta ?? {});
    return Array.from(new Set([...SYNCABLE, ...metaKeys]));
  }, [statuses]);

  const plaidConnected = Boolean(statuses?.plaid);
  const quickbooksConnected = Boolean(statuses?.quickbooks) || quickbooksFromOrg;

  React.useEffect(() => {
    onLedgerConnectorsChange?.({ plaid: plaidConnected, quickbooks: quickbooksConnected });
  }, [plaidConnected, quickbooksConnected, onLedgerConnectorsChange]);

  const activeType = activeCat as ConnectorType | null;
  const connectedSpecs = React.useMemo(
    () => CONNECTORS.filter((spec) => Boolean(statuses[spec.key])),
    [statuses],
  );
  const visible = React.useMemo(
    () =>
      CONNECTORS.filter(
        (spec) => (!activeType || spec.type === activeType) && matchesConnectorQuery(spec, filter),
      ),
    [activeType, filter],
  );
  const unconnectedVisible = React.useMemo(
    () => visible.filter((spec) => !statuses[spec.key]),
    [visible, statuses],
  );
  const groups = React.useMemo(() => connectorsByType(unconnectedVisible), [unconnectedVisible]);
  const railGroups = React.useMemo(
    () => connectorsByType().map((g) => ({ group: g.group, count: g.connectors.length })),
    [],
  );

  const renderTile = (spec: ConnectorSpec) => {
    const connected = Boolean(statuses[spec.key]);
    const lastSyncedAt = statuses._lastSyncedAt?.[spec.key] || null;
    const syncError = syncErrors[spec.key];
    const isSyncing = syncing.has(spec.key);
    return (
      <ConnectorTile
        key={spec.key}
        spec={spec}
        connected={connected}
        isSyncing={isSyncing}
        isOpen={expandedKey === spec.key}
        onToggle={() => setExpandedKey(expandedKey === spec.key ? null : spec.key)}
        onBring={(targetSpec) => {
          setBridgeSpec(targetSpec);
          setBridgeOpen(true);
          openBringAnything(targetSpec);
        }}
      >
        {spec.key === 'keela' ? (
          <KeelaCsvImport
            nonprofitId={nonprofitId ?? ''}
            onComplete={() => {
              void confirmConnection?.('keela');
              void fetchStatuses();
            }}
          />
        ) : (
          <ExpandedContent
            item={toDetailItem(spec)}
            connected={connected}
            isAdmin={isAdmin}
            isSyncing={isSyncing}
            syncError={syncError}
            isConnecting={spec.key === 'stripe' && connectingStripe}
            connectorMeta={statuses._connectorMeta?.[spec.key] || null}
            lastSyncedAt={lastSyncedAt}
            onConnect={handleConnect}
            onSync={handleSync}
            onReconnect={handleReconnect}
            onOpenWorkflows={() => setShowWorkflows(true)}
            syncable={syncableKeys}
            hasReconnect={HAS_RECONNECT}
          />
        )}
      </ConnectorTile>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <IntegrationsTabModals
        nonprofitId={nonprofitId}
        showPlaid={showPlaid}
        setShowPlaid={setShowPlaid}
        showLgl={showLgl}
        setShowLgl={setShowLgl}
        showWorkflows={showWorkflows}
        setShowWorkflows={setShowWorkflows}
        plaidConnected={Boolean(statuses.plaid)}
        apiKeyProvider={apiKeyProvider}
        setApiKeyProvider={setApiKeyProvider}
        bridgeOpen={bridgeOpen}
        setBridgeOpen={setBridgeOpen}
        bridgeSpec={bridgeSpec}
        confirmConnection={confirmConnection}
        fetchStatuses={fetchStatuses}
      />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div className={vaultCss.connectedBar}>
          <h4>Connected</h4>
        </div>
        {connectedSpecs.length === 0 ? (
          <p
            style={{
              margin: 0,
              fontSize: '0.82rem',
              color: 'var(--ml-color-text-muted, #8a8a8a)',
            }}
          >
            Search below to connect your bank, accounting, or donor tools.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '0.5rem',
            }}
          >
            {connectedSpecs.map(renderTile)}
          </div>
        )}
      </section>

      <ConnectorFinder
        query={filter}
        onQueryChange={setFilter}
        activeType={activeType}
        onTypeChange={(next) => setActiveCat(next)}
        groups={railGroups}
        total={CONNECTORS.length}
      />

      {visible.length === 0 && (
        <p
          style={{
            margin: 0,
            fontSize: '0.82rem',
            color: 'var(--ml-color-text-muted, #8a8a8a)',
          }}
        >
          Nothing matches that. It can still come in: bring the export below and Phil will map it.
        </p>
      )}

      {groups.map(({ group, connectors }) => (
        <section
          key={group.type}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <h4
              style={{
                margin: 0,
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            >
              {group.label}
            </h4>
            <span style={{ fontSize: '0.7rem', color: 'var(--ml-color-text-muted, #8a8a8a)' }}>
              {group.blurb}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '0.5rem',
            }}
          >
            {connectors.map(renderTile)}
          </div>
        </section>
      ))}

      <BringAnything
        onOpenBridge={() => {
          setBridgeSpec(null);
          setBridgeOpen(true);
        }}
      />
    </div>
  );
};

export default IntegrationsTab;
