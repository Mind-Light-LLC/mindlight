import { useCallback, useRef, useState } from 'react';
import { integrationsApi, financialsApi } from '@api';
import type { ConnectorCustodyMode } from '@api/domains/integrations';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { trackEvent } from '@lib/monitoring';
import { CONNECTORS } from '@config/integrations/catalog';
import {
  parseStagedVaultLogin,
  storePhilHandoff,
  type StagedVaultLoginAction,
} from '@features/phil';
import { LOGIN_URLS } from '../../tabs/IntegrationsTab/constants';
import { API_KEY_PROVIDER_KEYS } from '../apiKeyProviders';
import {
  formatConnectConfirmation,
  hasLiveConnectorData,
  hasSyncSummaryPayload,
  isRecord,
  type PhilConnectConfirmation,
} from './connectConfirmationFormat';

export {
  formatConnectConfirmation,
  parseOAuthConnectReturn,
  resolveConnectDestination,
  type PhilConnectConfirmation,
} from './connectConfirmationFormat';

const SANDBOX_TENANTS = ['unclaimed-user-dashboard', 'mind-light-test-nonprofit'];
const OAUTH_REDIRECT_PROVIDERS = ['hubspot', 'blackbaud', 'financialedge'];
const DEDICATED_PROVIDERS = ['plaid', 'littlegreenlight', 'quickbooks', 'stripe', 'salesforce'];
const MIRROR_DEFAULT_SET = new Set(
  'quickbooks,plaid,stripe,ramp,brex,financialedge,xero,netsuite,adp,gusto,square,paypal'.split(
    ',',
  ),
);

export type StackPlanItem = NonNullable<StagedVaultLoginAction['stackItems']>[number];

export function consumeConnectStackSearchParam(): StackPlanItem[] {
  if (typeof window === 'undefined') return [];
  const search = window.location?.search ?? '';
  if (!search || !search.includes('connectStack=')) return [];
  const items =
    parseStagedVaultLogin(null, `https://mindlight.studio/dashboard${search}`)?.stackItems ?? [];
  const params = new URLSearchParams(search);
  params.delete('connectStack');
  const qs = params.toString();
  const url = `${window.location?.pathname || '/dashboard'}${qs ? `?${qs}` : ''}${window.location?.hash || ''}`;
  try {
    window.history?.replaceState?.(window.history.state, '', url);
  } catch {
    /* ignore synthetic test location restrictions */
  }
  return items;
}

export const resolveLauncherDefaultCustody = (provider: string): ConnectorCustodyMode =>
  MIRROR_DEFAULT_SET.has(provider.trim().toLowerCase()) ? 'mirrored' : 'adopted';

export const LAUNCHER_PROVIDER_KEYS: readonly string[] = DEDICATED_PROVIDERS.concat(
  OAUTH_REDIRECT_PROVIDERS,
  API_KEY_PROVIDER_KEYS,
);
export const PHIL_CONNECT_CONFIRMED_EVENT = 'phil-connect-confirmed';

const PROVIDER_LABELS: Record<string, string> = Object.fromEntries([
  ...CONNECTORS.map((c) => [c.key, c.name]),
  ['givebutter', 'Givebutter'],
]);

export type UseConnectLauncherOptions =
  | { onConnected?: (confirmation: PhilConnectConfirmation) => void }
  | ((confirmation: PhilConnectConfirmation) => void);

const isBareQueuedPlaceholder = (v: unknown): boolean =>
  isRecord(v) &&
  Object.keys(v).length > 0 &&
  Object.keys(v).every((k) => k === 'status' || k === 'queued');

export const useConnectLauncher = (
  nonprofitId: string | undefined | null,
  options?: UseConnectLauncherOptions,
) => {
  const alertDialog = useAlertDialog();
  const [showPlaid, setShowPlaid] = useState(false);
  const [showLgl, setShowLgl] = useState(false);
  const [apiKeyProvider, setApiKeyProvider] = useState<string | null>(null);
  const [connectingStripe, setConnectingStripe] = useState(false);
  const [lastConfirmation, setLastConfirmation] = useState<PhilConnectConfirmation | null>(null);
  const custodyByKeyRef = useRef<Record<string, ConnectorCustodyMode>>({});

  const onConnectedRef = useRef(typeof options === 'function' ? options : options?.onConnected);
  onConnectedRef.current = typeof options === 'function' ? options : options?.onConnected;

  const clearConfirmation = useCallback(() => setLastConfirmation(null), []);
  const reportError = (message: string, title = 'Connection failed') =>
    alertDialog({ title, message, variant: 'error' });

  const canQueryLive = Boolean(
    nonprofitId &&
    !SANDBOX_TENANTS.includes(nonprofitId) &&
    typeof integrationsApi.getConnectorStatus === 'function',
  );

  const confirmConnection = useCallback(
    async (provider: string, syncSummary?: unknown): Promise<PhilConnectConfirmation> => {
      const key = provider.trim().toLowerCase();
      let resolved = syncSummary;
      if (
        (resolved === undefined || isBareQueuedPlaceholder(resolved)) &&
        canQueryLive &&
        nonprofitId
      ) {
        try {
          const res = await integrationsApi.getConnectorStatus(nonprofitId, key);
          if (res && !res.error && hasLiveConnectorData(res.data, key)) resolved = res.data;
        } catch {
          /* fall back to honest queued status */
        }
      }
      const detail = formatConnectConfirmation(key, resolved);
      trackEvent('connector_connected', { provider: key });
      setLastConfirmation(detail);
      onConnectedRef.current?.(detail);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail }));
      }
      const sourceContext = { connectorConfirmation: detail };
      storePhilHandoff({ openLatest: true, modeKey: detail.destination.modeKey, sourceContext });
      return detail;
    },
    [canQueryLive, nonprofitId],
  );

  const pollConfirmation = useCallback(
    async (provider: string): Promise<PhilConnectConfirmation | null> => {
      const key = provider.trim().toLowerCase();
      if (!canQueryLive || !nonprofitId || !key) return null;
      try {
        const res = await integrationsApi.getConnectorStatus(nonprofitId, key);
        if (!res || res.error || !hasLiveConnectorData(res.data, key)) return null;
        const detail = formatConnectConfirmation(key, res.data);
        setLastConfirmation(detail);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail }));
        }
        return detail;
      } catch {
        return null;
      }
    },
    [canQueryLive, nonprofitId],
  );

  const followConsentUrl = async (
    key: string,
    start: () => Promise<{ data: { url?: string } | null; error: Error | null }>,
  ) => {
    try {
      const { data, error } = await start();
      if (error) throw error;
      if (hasSyncSummaryPayload(data)) await confirmConnection(key, data);
      if (data?.url) window.location.href = data.url;
      else if (!hasSyncSummaryPayload(data)) throw new Error('missing authorization URL');
    } catch (e) {
      console.error(`[${key}] Connect error:`, e);
      reportError(
        `Could not start the ${PROVIDER_LABELS[key] ?? key} authorization. Nothing was connected, so it is safe to try again.`,
      );
    }
  };

  const startChunkedSync = useCallback(
    async (
      provider: string,
      opts?: { custody?: ConnectorCustodyMode; initialSummary?: unknown },
    ): Promise<PhilConnectConfirmation> => {
      const key = provider.trim().toLowerCase();
      const custody =
        opts?.custody ?? custodyByKeyRef.current[key] ?? resolveLauncherDefaultCustody(key);
      custodyByKeyRef.current[key] = custody;
      let summary = opts?.initialSummary;
      if (
        nonprofitId &&
        !SANDBOX_TENANTS.includes(nonprofitId) &&
        typeof integrationsApi.syncConnector === 'function'
      ) {
        const res = await Promise.resolve(
          integrationsApi.syncConnector({
            nonprofitId,
            provider: key,
            fullSync: true,
            chunked: true,
            custody,
          }),
        ).catch(() => null);
        if (summary === undefined && res && !res.error && isRecord(res.data)) {
          summary = Object.keys(res.data).length > 0 ? res.data : { status: 'syncing' };
        }
      }
      return confirmConnection(key, summary);
    },
    [confirmConnection, nonprofitId],
  );

  const connect = async (key: string, connectOpts?: { custody?: ConnectorCustodyMode }) => {
    const normKey = key.trim().toLowerCase();
    trackEvent('connector_auth_started', {
      provider: normKey,
      custody: connectOpts?.custody ?? resolveLauncherDefaultCustody(normKey),
    });
    if (connectOpts?.custody) {
      custodyByKeyRef.current[normKey] = connectOpts.custody;
      if (
        nonprofitId &&
        !SANDBOX_TENANTS.includes(nonprofitId) &&
        typeof integrationsApi.setConnectorCustody === 'function'
      ) {
        void integrationsApi
          .setConnectorCustody(nonprofitId, normKey, connectOpts.custody)
          .catch(() => null);
      }
    }
    if (nonprofitId && SANDBOX_TENANTS.includes(nonprofitId)) {
      const message =
        'Live integrations are locked in sandbox mode. Please exit the sandbox or register your organization to connect external accounts.';
      alertDialog({ title: 'Sandbox mode', message, variant: 'warning' });
      return;
    }
    const returnUrl = window.location.href;
    if (key === 'plaid') setShowPlaid(true);
    else if (key === 'littlegreenlight') setShowLgl(true);
    else if (key === 'quickbooks')
      await followConsentUrl(key, () => integrationsApi.quickbooksAuth({ nonprofitId, returnUrl }));
    else if (key === 'stripe') {
      setConnectingStripe(true);
      try {
        const { data, error } = await financialsApi.createStripeConnectAccount({
          nonprofitId,
          returnUrl,
        });
        if (error) {
          console.error('[Stripe Connect]', error);
          reportError(
            `Cannot connect to Stripe right now (Error: ${error.message || 'Server error'}).`,
          );
          return;
        }
        if (hasSyncSummaryPayload(data)) await confirmConnection('stripe', data);
        if (data?.url) window.location.href = data.url;
        else if (!hasSyncSummaryPayload(data)) throw new Error('missing Stripe onboarding URL');
      } catch (e) {
        console.error('[Stripe Connect]', e);
        reportError('Cannot connect to Stripe right now.');
      } finally {
        setConnectingStripe(false);
      }
    } else if (key === 'salesforce')
      await followConsentUrl(key, () => integrationsApi.salesforceAuth({ nonprofitId, returnUrl }));
    else if (OAUTH_REDIRECT_PROVIDERS.includes(key)) {
      const isPrimary = key !== 'hubspot';
      await followConsentUrl(key, () =>
        integrationsApi.connectProvider({ nonprofitId, provider: key, isPrimary, returnUrl }),
      );
    } else if (API_KEY_PROVIDER_KEYS.includes(key)) setApiKeyProvider(key);
    else if (LOGIN_URLS[key]) {
      window.open(LOGIN_URLS[key], '_blank', 'noopener,noreferrer');
      reportError(
        `Phil did not store a connection. The ${PROVIDER_LABELS[key] ?? key} sign-in page opened in a new tab.`,
        'Not connected',
      );
    } else
      reportError(
        `Cannot connect to ${key} right now. Please try again later.`,
        'Connection unavailable',
      );
  };

  const activeApiKeyCustody = apiKeyProvider
    ? (custodyByKeyRef.current[apiKeyProvider] ?? resolveLauncherDefaultCustody(apiKeyProvider))
    : undefined;

  return {
    connect,
    startChunkedSync,
    activeApiKeyCustody,
    connectingStripe,
    confirmConnection,
    pollConfirmation,
    lastConfirmation,
    clearConfirmation,
    showPlaid,
    setShowPlaid,
    showLgl,
    setShowLgl,
    apiKeyProvider,
    setApiKeyProvider,
  };
};
