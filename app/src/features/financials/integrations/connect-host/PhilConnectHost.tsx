import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectorCustodyMode } from '@api/domains/integrations';
import PlaidLink from '../PlaidLink';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  PhilVaultLoginModal,
  dispatchDashboardTabNavigation,
  parseStagedVaultLogin,
  type PhilLaunchIntegrationDetail,
  type PhilLaunchVaultLoginDetail,
  type StagedVaultLoginAction,
} from '@features/phil';
import { CONNECTORS } from '@config/integrations/catalog';
import { Modal } from '@components/ui/Modal';
import { GoogleWorkspaceSyncModal, type GoogleWorkspaceSyncTab } from '@features/files';
import LGLConnect from '../LGLConnect';
import ApiKeyConnect from '../ApiKeyConnect';
import { clearCsvPortProgress, subscribeCsvPortProgress } from '../csvPortProgressStore';
import type { OpenConnectToolsModalDetail } from './connectToolsV8Data';
import { InlineCatalogIntakeModal } from './InlineCatalogIntakeModal';
import { PortingCapsuleBanner } from './PortingCapsuleBanner';
import {
  LAUNCHER_PROVIDER_KEYS,
  consumeConnectStackSearchParam,
  formatConnectConfirmation,
  parseOAuthConnectReturn,
  useConnectLauncher,
  type PhilConnectConfirmation,
  type StackPlanItem,
} from './useConnectLauncher';

const OPEN_CONNECT_TOOLS_MODAL_EVENT = 'ml-open-connect-tools-modal';
export const PHIL_MINIMIZE_TO_CAPSULE_EVENT = 'ml-phil-minimize-to-capsule';
const GOOGLE_WORKSPACE_KEYS = new Set(
  'google,googledrive,google_workspace,gmail,google_docs,google_sheets'.split(','),
);
const googleTabFor = (key: string): GoogleWorkspaceSyncTab =>
  key === 'google_docs' ? 'docs' : key === 'google_sheets' ? 'sheets' : 'gmail';
type IntakeTarget = { provider: string; custody?: ConnectorCustodyMode };
type GoogleTarget = { provider: string; initialTab: GoogleWorkspaceSyncTab };

export interface PhilMinimizeToCapsuleDetail {
  provider: string;
  providerName?: string;
  synced?: number;
  total?: number;
}

// eslint-disable-next-line no-restricted-syntax -- Modal code splitting keeps ConnectYourToolsModal out of financials.js entry chunk.
const LazyConnectYourToolsModal = lazy(() => import('./ConnectYourToolsModal'));

const OVERLAY_STYLE = {
  position: 'fixed',
  inset: 0,
  background: 'var(--ml-color-scrim, rgba(0,0,0,0.5))',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
} as const;

export type PhilConnectHostProps = {
  nonprofitId?: string | null;
  onConfirmConnection?: (confirmation: PhilConnectConfirmation) => void;
};

type PhilLaunchIntegrationWithConfirmation = PhilLaunchIntegrationDetail & {
  custody?: ConnectorCustodyMode;
  syncSummary?: unknown;
  onConfirmed?: (confirmation: PhilConnectConfirmation) => void;
};

export const PhilConnectHost = ({ nonprofitId, onConfirmConnection }: PhilConnectHostProps) => {
  const onConfirmRef = useRef(onConfirmConnection);
  onConfirmRef.current = onConfirmConnection;
  const launchConfirmRef = useRef<((confirmation: PhilConnectConfirmation) => void) | null>(null);

  const handleConfirmed = useCallback((confirmation: PhilConnectConfirmation) => {
    onConfirmRef.current?.(confirmation);
    launchConfirmRef.current?.(confirmation);
    launchConfirmRef.current = null;
  }, []);

  const launcher = useConnectLauncher(nonprofitId, handleConfirmed);
  const { connect, startChunkedSync, activeApiKeyCustody, confirmConnection, pollConfirmation } =
    launcher;
  const { lastConfirmation, clearConfirmation, showPlaid, setShowPlaid, showLgl, setShowLgl } =
    launcher;
  const { apiKeyProvider, setApiKeyProvider } = launcher;
  const [vaultLogin, setVaultLogin] = useState<{
    action: StagedVaultLoginAction;
    initialView: 'login' | 'computer';
  } | null>(null);
  const [stackPlanItems, setStackPlanItems] = useState<StackPlanItem[]>([]);
  const [connectToolsOpen, setConnectToolsOpen] = useState(false);
  const [csvConfirmation, setCsvConfirmation] = useState<PhilConnectConfirmation | null>(null);
  const [catalogIntake, setCatalogIntake] = useState<IntakeTarget | null>(null);
  const [googleSync, setGoogleSync] = useState<GoogleTarget | null>(null);

  const routeProviderConnect = useCallback(
    (rawKey: string, custody: ConnectorCustodyMode | undefined, connectFn: typeof connect) => {
      const normKey = rawKey.trim().toLowerCase();
      if (GOOGLE_WORKSPACE_KEYS.has(normKey)) {
        setGoogleSync({ provider: normKey, initialTab: googleTabFor(normKey) });
      } else if (!LAUNCHER_PROVIDER_KEYS.includes(normKey)) {
        setCatalogIntake({ provider: normKey, custody });
      } else {
        void connectFn(rawKey, custody ? { custody } : undefined);
      }
    },
    [],
  );

  const close = useCallback(() => {
    setShowPlaid(false);
    setShowLgl(false);
    setApiKeyProvider(null);
    setVaultLogin(null);
    setConnectToolsOpen(false);
    setCatalogIntake(null);
    setGoogleSync(null);
  }, [setShowPlaid, setShowLgl, setApiKeyProvider]);

  const dismissCapsule = useCallback(() => {
    if (csvConfirmation) clearCsvPortProgress(csvConfirmation.provider);
    setCsvConfirmation(null);
    clearConfirmation();
  }, [clearConfirmation, csvConfirmation]);

  const liveRef = useRef({ connect, startChunkedSync, confirmConnection, close });
  liveRef.current = { connect, startChunkedSync, confirmConnection, close };

  useEffect(
    () =>
      subscribeCsvPortProgress((e) => {
        if (!e) return setCsvConfirmation(null);
        const previewOnly = e.status === 'validated_preview_only' || e.persisted === false;
        setCsvConfirmation(
          formatConnectConfirmation(e.provider, {
            providerName: e.providerName,
            status: e.status === 'running' ? 'syncing' : e.status,
            synced: previewOnly ? 0 : e.rowsProcessed,
            total: e.totalRows,
            ...(previewOnly ? { persisted: false, persistedRowCount: 0 } : {}),
            sliceIndex: e.sliceIndex,
            estimatedSlices: e.totalSlices,
            quarantinedCount: e.quarantinedCount,
          }),
        );
      }),
    [],
  );

  useEffect(() => {
    const onLaunch = (event: Event) => {
      const detail = (event as CustomEvent<PhilLaunchIntegrationWithConfirmation>).detail;
      const provider = detail?.provider;
      if (!provider) return;
      detail.handled = true;
      if (typeof detail.onConfirmed === 'function') launchConfirmRef.current = detail.onConfirmed;
      if (detail.syncSummary !== undefined) {
        void liveRef.current.confirmConnection(provider, detail.syncSummary);
        return;
      }
      routeProviderConnect(provider, detail.custody, liveRef.current.connect);
    };
    const onVaultLaunch = (event: Event) => {
      const d = (event as CustomEvent<PhilLaunchVaultLoginDetail>).detail;
      const action = parseStagedVaultLogin({ ...d, kind: 'platform_vault_login' });
      if (!action) return;
      d.handled = true;
      setVaultLogin({ action, initialView: d.initialView ?? 'login' });
    };
    const onOpenConnectTools = (event: Event) => {
      const detail = (event as CustomEvent<OpenConnectToolsModalDetail | undefined>).detail;
      if (detail?.stackItems?.length) setStackPlanItems([...detail.stackItems]);
      setConnectToolsOpen(true);
    };
    const onMinimizeToCapsule = (event: Event) => {
      const d = (event as CustomEvent<PhilMinimizeToCapsuleDetail>).detail;
      const provider = d?.provider?.trim().toLowerCase();
      if (!provider) return;
      liveRef.current.close();
      const seed = {
        status: 'syncing',
        ...(typeof d.synced === 'number' ? { synced: d.synced } : {}),
        ...(typeof d.total === 'number' ? { total: d.total } : {}),
        ...(d.providerName ? { providerName: d.providerName } : {}),
      };
      void liveRef.current.confirmConnection(provider, seed);
    };

    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    window.addEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, onVaultLaunch);
    window.addEventListener(OPEN_CONNECT_TOOLS_MODAL_EVENT, onOpenConnectTools);
    window.addEventListener(PHIL_MINIMIZE_TO_CAPSULE_EVENT, onMinimizeToCapsule);

    const search = typeof window !== 'undefined' ? (window.location?.search ?? '') : '';
    const stackFromUrl = consumeConnectStackSearchParam();
    if (stackFromUrl.length > 0) {
      setStackPlanItems(stackFromUrl);
      setConnectToolsOpen(true);
    } else if (search) {
      const fromUrl = parseStagedVaultLogin(null, `https://mindlight.studio/dashboard${search}`);
      if (fromUrl) {
        const view = new URLSearchParams(search).get('view') === 'computer' ? 'computer' : 'login';
        setVaultLogin({ action: fromUrl, initialView: view });
      }
    }
    const oauthReturn = parseOAuthConnectReturn(search);
    if (oauthReturn) {
      if (oauthReturn.summary?.synced)
        void liveRef.current.confirmConnection(oauthReturn.provider, oauthReturn.summary);
      else
        void liveRef.current.startChunkedSync(oauthReturn.provider, {
          initialSummary: oauthReturn.summary,
        });
    }
    return () => {
      window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
      window.removeEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, onVaultLaunch);
      window.removeEventListener(OPEN_CONNECT_TOOLS_MODAL_EVENT, onOpenConnectTools);
      window.removeEventListener(PHIL_MINIMIZE_TO_CAPSULE_EVENT, onMinimizeToCapsule);
    };
  }, [routeProviderConnect]);

  const queuedProvider = lastConfirmation?.status === 'queued' ? lastConfirmation.provider : null;
  useEffect(() => {
    if (!queuedProvider || !nonprofitId?.trim()) return undefined;
    const id = window.setInterval(() => void pollConfirmation(queuedProvider), 2500);
    return () => window.clearInterval(id);
  }, [queuedProvider, nonprofitId, pollConfirmation]);

  const handleModalConnected = useCallback(
    (provider: string, summary?: unknown, triggerChunked = false) => {
      close();
      if (triggerChunked) void startChunkedSync(provider, { initialSummary: summary });
      else void confirmConnection(provider, summary);
    },
    [close, confirmConnection, startChunkedSync],
  );

  const activeConfirmation = csvConfirmation ?? lastConfirmation;
  const hasModalOpen = Boolean(
    showPlaid ||
    showLgl ||
    apiKeyProvider ||
    vaultLogin ||
    connectToolsOpen ||
    catalogIntake ||
    googleSync,
  );

  useEffect(() => {
    if (!hasModalOpen && !activeConfirmation) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (hasModalOpen) close();
        else dismissCapsule();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasModalOpen, activeConfirmation, close, dismissCapsule]);

  if (!hasModalOpen && !activeConfirmation) return null;

  const apiKeyName =
    CONNECTORS.find((c) => c.key === apiKeyProvider)?.name ??
    (apiKeyProvider === 'givebutter' ? 'Givebutter' : apiKeyProvider);

  return (
    <>
      {connectToolsOpen ? (
        <Suspense fallback={null}>
          <LazyConnectYourToolsModal
            isOpen={true}
            onClose={() => setConnectToolsOpen(false)}
            nonprofitId={nonprofitId}
            initialStackItems={stackPlanItems}
            onLaunchRealConnect={(providerKey: string, custody?: ConnectorCustodyMode) => {
              setConnectToolsOpen(false);
              routeProviderConnect(providerKey, custody, connect);
            }}
          />
        </Suspense>
      ) : null}
      {googleSync ? (
        <GoogleWorkspaceSyncModal
          isOpen
          nonprofitId={nonprofitId}
          initialTab={googleSync.initialTab}
          onClose={close}
          onSynced={(summary) => void confirmConnection(googleSync.provider, summary)}
        />
      ) : null}
      <Modal
        isOpen={!!catalogIntake}
        onClose={close}
        size="md"
        aria-label={
          catalogIntake
            ? `Import from ${CONNECTORS.find((c) => c.key === catalogIntake.provider)?.name ?? catalogIntake.provider}`
            : 'Import records'
        }
      >
        {catalogIntake ? (
          <InlineCatalogIntakeModal
            provider={catalogIntake.provider}
            nonprofitId={nonprofitId}
            custody={catalogIntake.custody}
            onConnected={(summary) => handleModalConnected(catalogIntake.provider, summary)}
            onCancel={close}
          />
        ) : null}
      </Modal>
      {vaultLogin ? (
        <Suspense fallback={null}>
          <PhilVaultLoginModal
            isOpen={true}
            onClose={close}
            nonprofitId={nonprofitId}
            action={vaultLogin.action}
            initialView={vaultLogin.initialView}
            onConnected={(providerKey: string) => void confirmConnection(providerKey)}
          />
        </Suspense>
      ) : null}
      <Modal
        isOpen={!!apiKeyProvider}
        onClose={close}
        size="md"
        aria-label={`Connect ${apiKeyName}`}
      >
        {apiKeyProvider && (
          <ApiKeyConnect
            provider={apiKeyProvider}
            nonprofitId={nonprofitId}
            custody={activeApiKeyCustody}
            onConnected={(summary) => handleModalConnected(apiKeyProvider, summary)}
            onCancel={close}
          />
        )}
      </Modal>
      {(showPlaid || showLgl) && (
        <div role="presentation" style={OVERLAY_STYLE} onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={showPlaid ? 'Connect a bank account' : 'Connect Little Green Light'}
            onClick={(e) => e.stopPropagation()}
            style={showLgl ? { width: '100%', maxWidth: '500px' } : undefined}
          >
            {showPlaid && (
              <PlaidLink
                nonprofitId={nonprofitId}
                onSuccess={(data?: unknown) => handleModalConnected('plaid', data, true)}
                onClose={close}
              />
            )}
            {showLgl && (
              <LGLConnect
                nonprofitId={nonprofitId}
                onConnectionChange={(conn?: unknown) => {
                  if (conn === null) close();
                  else handleModalConnected('littlegreenlight', conn, true);
                }}
              />
            )}
          </div>
        </div>
      )}
      {activeConfirmation && !hasModalOpen && (
        <PortingCapsuleBanner
          confirmation={activeConfirmation}
          onNavigateDestination={dispatchDashboardTabNavigation}
          onDismiss={dismissCapsule}
        />
      )}
    </>
  );
};

export default PhilConnectHost;
