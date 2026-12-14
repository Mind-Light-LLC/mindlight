import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { integrationsApi } from '@api';
import type { ConnectorCustodyMode, ConnectorReadinessEntry } from '@api/domains/integrations';
import { CONNECTORS, type ConnectorSpec } from '@config/integrations/catalog';
import { PHIL_LAUNCH_INTEGRATION_EVENT, dispatchIntegrationConnectLaunch } from '@features/phil';
import { runChunkedCsvPort } from '../chunkedCsvPort';
import {
  dispatchPhilConnectorIntake,
  dispatchVaultPortalLogin,
  trackConnectorDrawerOpened,
  trackConnectorSetupClicked,
  trackDrawerCsvImportStarted,
} from './connectToolsTelemetry';
import {
  getAllCsvPortProgress,
  subscribeCsvPortProgress,
  type CsvPortProgressEvent,
} from '../csvPortProgressStore';
import { mergeCsvProgressIntoReadiness, resolveStackPlanSpecs } from './ConnectStackPlanBanner';
import {
  OPEN_CONNECT_TOOLS_MODAL_EVENT,
  SPEC_BY_KEY,
  buildConfirmedReadiness,
  filterAndOrderConnectors,
  isVerifiedConnected,
  principalRecommendationReasons,
  resolveToolActionRoute,
  type ConnectToolsFilterTab,
  type ConnectToolsPrincipalKind,
  type OpenConnectToolsModalDetail,
} from './connectToolsV8Data';
import { useConnectRecommendations } from './useConnectRecommendations';
import {
  PHIL_CONNECT_CONFIRMED_EVENT,
  consumeConnectStackSearchParam,
  resolveLauncherDefaultCustody,
  type PhilConnectConfirmation,
  type StackPlanItem,
} from './useConnectLauncher';

export const launchDirectConnect = (
  key: string,
  custody?: ConnectorCustodyMode,
  customLaunch?: (providerKey: string, custody?: ConnectorCustodyMode) => void,
) => {
  if (customLaunch) customLaunch(key, custody);
  else if (typeof window !== 'undefined') {
    if (!custody && dispatchIntegrationConnectLaunch(key)) return;
    const detail = { provider: key, label: null, ...(custody ? { custody } : {}), handled: false };
    window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, { detail }));
  }
};

const toCustodyMap = (items: readonly StackPlanItem[]): Record<string, ConnectorCustodyMode> =>
  Object.fromEntries(items.map((i) => [i.providerKey, i.custody]));

export function useConnectToolsDrawerState(params: {
  isOpen?: boolean;
  onClose?: () => void;
  nonprofitId?: string | null;
  principalKind?: ConnectToolsPrincipalKind | null;
  initialStackItems?: readonly StackPlanItem[];
  onLaunchRealConnect?: (providerKey: string, custody?: ConnectorCustodyMode) => void;
}) {
  const { isOpen, onClose, nonprofitId, principalKind, initialStackItems, onLaunchRealConnect } =
    params;
  const [eventPrincipalKind, setEventPrincipalKind] = useState<ConnectToolsPrincipalKind | null>(
    null,
  );
  const effectivePrincipalKind = principalKind ?? eventPrincipalKind;
  const [stackPlan, setStackPlan] = useState<StackPlanItem[]>(() =>
    initialStackItems?.length ? [...initialStackItems] : consumeConnectStackSearchParam(),
  );
  const [showAll, setShowAll] = useState(false);
  const [custodyByKey, setCustodyByKey] = useState<Record<string, ConnectorCustodyMode>>(() =>
    toCustodyMap(stackPlan),
  );
  const [ui, setUi] = useState({
    open: Boolean(isOpen) || stackPlan.length > 0,
    view: 'tools' as 'tools' | 'vault',
    vaultKey: null as string | null,
    query: '',
    filter: 'recommended' as ConnectToolsFilterTab,
    err: null as string | null,
  });
  const patchUi = useCallback((u: Partial<typeof ui>) => setUi((s) => ({ ...s, ...u })), []);
  const [baseReadiness, setBaseReadiness] = useState<Record<string, ConnectorReadinessEntry>>({});
  const [csvMap, setCsvMap] = useState<Record<string, CsvPortProgressEvent>>(() =>
    getAllCsvPortProgress(),
  );
  const [syncingKeys, setSyncingKeys] = useState<Record<string, boolean>>({});
  const csvTargetSpecRef = useRef<ConnectorSpec | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const effectiveOpen = isOpen !== undefined ? isOpen || ui.open : ui.open;

  useEffect(() => {
    mountedRef.current = true;
    const unsub = subscribeCsvPortProgress((_, all) => setCsvMap(all));
    return () => {
      mountedRef.current = false;
      unsub();
    };
  }, []);

  const initialSig = (initialStackItems ?? [])
    .map((i) => `${i.providerKey}:${i.custody}`)
    .join(',');
  const prevSigRef = useRef(initialSig);
  useEffect(() => {
    if (!initialSig || initialSig === prevSigRef.current || !initialStackItems?.length) return;
    prevSigRef.current = initialSig;
    setStackPlan([...initialStackItems]);
    setShowAll(false);
    setCustodyByKey((p) => ({ ...p, ...toCustodyMap(initialStackItems) }));
  }, [initialSig, initialStackItems]);

  const readinessByKey = useMemo(
    () => mergeCsvProgressIntoReadiness(baseReadiness, csvMap),
    [baseReadiness, csvMap],
  );

  const refreshReadiness = useCallback(async () => {
    if (!nonprofitId?.trim()) return;
    try {
      const res = await integrationsApi.getConnectorReadiness(nonprofitId);
      if (mountedRef.current) {
        patchUi({ err: null });
        setBaseReadiness(res.byProvider);
      }
    } catch {
      if (mountedRef.current)
        patchUi({ err: 'Could not load live connector status. Try again shortly.' });
    }
  }, [nonprofitId, patchUi]);

  useEffect(() => {
    if (!effectiveOpen) return;
    trackConnectorDrawerOpened(ui.filter, stackPlan.length > 0);
    void refreshReadiness();
  }, [effectiveOpen, refreshReadiness, stackPlan.length, ui.filter]);

  const hasActivePort = useMemo(
    () =>
      Object.keys(syncingKeys).length > 0 ||
      Object.values(baseReadiness).some(
        (e) => e.status === 'syncing' || e.syncRunStatus === 'running',
      ),
    [baseReadiness, syncingKeys],
  );

  useEffect(() => {
    if (!effectiveOpen || !hasActivePort || !nonprofitId?.trim()) return undefined;
    const id = window.setInterval(() => void refreshReadiness(), 2500);
    return () => window.clearInterval(id);
  }, [effectiveOpen, hasActivePort, nonprofitId, refreshReadiness]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<OpenConnectToolsModalDetail>).detail;
      patchUi({
        open: true,
        ...(typeof d?.initialQuery === 'string' ? { query: d.initialQuery } : {}),
        ...(d?.initialFilter ? { filter: d.initialFilter } : {}),
      });
      if (d?.principalKind !== undefined) setEventPrincipalKind(d.principalKind);
      if (d?.stackItems?.length) {
        setStackPlan([...d.stackItems]);
        setShowAll(false);
        setCustodyByKey((p) => ({ ...p, ...toCustodyMap(d.stackItems!) }));
      }
    };
    const onConfirmed = (e: Event) => {
      const d = (e as CustomEvent<PhilConnectConfirmation>).detail;
      const key = d?.provider?.trim().toLowerCase();
      if (key && nonprofitId?.trim())
        setBaseReadiness((p) => ({ ...p, [key]: buildConfirmedReadiness(p[key], key, d) }));
      void refreshReadiness();
    };
    window.addEventListener(OPEN_CONNECT_TOOLS_MODAL_EVENT, onOpen);
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
    return () => {
      window.removeEventListener(OPEN_CONNECT_TOOLS_MODAL_EVENT, onOpen);
      window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
    };
  }, [nonprofitId, patchUi, refreshReadiness]);

  const handleClose = useCallback(() => {
    patchUi({ open: false, view: 'tools', vaultKey: null });
    onClose?.();
  }, [onClose, patchUi]);

  const handleToggleCustody = useCallback(
    (key: string, next: ConnectorCustodyMode) => {
      setCustodyByKey((prev) => ({ ...prev, [key]: next }));
      if (nonprofitId?.trim() && typeof integrationsApi.setConnectorCustody === 'function') {
        void integrationsApi.setConnectorCustody(nonprofitId, key, next).catch(() => null);
      }
    },
    [nonprofitId],
  );

  const handleSyncNow = useCallback(
    async (toolKey: string) => {
      if (!nonprofitId?.trim() || syncingKeys[toolKey]) return;
      const custody = custodyByKey[toolKey] ?? resolveLauncherDefaultCustody(toolKey);
      setSyncingKeys((p) => ({ ...p, [toolKey]: true }));
      await integrationsApi
        .syncConnector({ nonprofitId, provider: toolKey, fullSync: true, chunked: true, custody })
        .catch(() => null);
      await refreshReadiness();
      if (mountedRef.current) setSyncingKeys(({ [toolKey]: _, ...rest }) => rest);
    },
    [custodyByKey, nonprofitId, refreshReadiness, syncingKeys],
  );

  const handlePrimaryConnect = useCallback(
    (toolKey: string) => {
      const spec =
        SPEC_BY_KEY.get(toolKey) ?? resolveStackPlanSpecs(stackPlan).find((s) => s.key === toolKey);
      if (!spec) return;
      const custody = custodyByKey[spec.key];
      const route = resolveToolActionRoute(spec, readinessByKey[spec.key]);
      trackConnectorSetupClicked(spec.key, route, custody);
      handleClose();
      if (route === 'direct_connect') {
        launchDirectConnect(spec.key, custody, onLaunchRealConnect);
        return;
      }
      dispatchPhilConnectorIntake(spec, custody);
    },
    [custodyByKey, handleClose, onLaunchRealConnect, readinessByKey, stackPlan],
  );

  const handlePortalSignIn = useCallback(
    (spec: ConnectorSpec, domain: string) => {
      const custody = custodyByKey[spec.key];
      handleClose();
      dispatchVaultPortalLogin(spec, domain, custody);
    },
    [custodyByKey, handleClose],
  );

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const [file, spec] = [e.target.files?.[0], csvTargetSpecRef.current];
    e.target.value = '';
    if (!file || !spec || !nonprofitId?.trim()) return;
    const custody = custodyByKey[spec.key] ?? resolveLauncherDefaultCustody(spec.key);
    trackDrawerCsvImportStarted(spec.key, custody, file.size);
    await runChunkedCsvPort({
      nonprofitId,
      provider: spec.key,
      providerName: spec.name,
      file,
      custody,
    }).catch((err: unknown) => {
      if (mountedRef.current)
        patchUi({ err: err instanceof Error ? err.message : `Could not import ${spec.name} CSV.` });
    });
  };

  const connectedSet = useMemo(
    () =>
      new Set(
        CONNECTORS.filter((s) => isVerifiedConnected(readinessByKey[s.key])).map((s) => s.key),
      ),
    [readinessByKey],
  );
  const activeOrConnected = useMemo(
    () =>
      new Set(
        CONNECTORS.filter((s) => {
          const r = readinessByKey[s.key];
          return (
            isVerifiedConnected(r) || r?.status === 'syncing' || r?.syncRunStatus === 'running'
          );
        }).map((s) => s.key),
      ),
    [readinessByKey],
  );
  const inStackView = stackPlan.length > 0 && !showAll && ui.query.trim().length === 0;
  const stackKeySet = useMemo(() => new Set(stackPlan.map((i) => i.providerKey)), [stackPlan]);
  const { signals: connectSignals, reasons: nonprofitReasons } =
    useConnectRecommendations(activeOrConnected);
  const reasons = useMemo(
    () => principalRecommendationReasons(effectivePrincipalKind) ?? nonprofitReasons,
    [effectivePrincipalKind, nonprofitReasons],
  );
  const visibleConnectors = useMemo(
    () =>
      inStackView
        ? resolveStackPlanSpecs(stackPlan)
        : filterAndOrderConnectors(
            ui.query,
            ui.filter,
            activeOrConnected,
            connectSignals,
            effectivePrincipalKind,
          ),
    [
      activeOrConnected,
      connectSignals,
      effectivePrincipalKind,
      inStackView,
      stackPlan,
      ui.filter,
      ui.query,
    ],
  );

  return {
    effectiveOpen,
    effectivePrincipalKind,
    ui,
    patchUi,
    stackPlan,
    setShowAll,
    custodyByKey,
    readinessByKey,
    syncingKeys,
    csvTargetSpecRef,
    csvFileInputRef,
    connectedSet,
    inStackView,
    stackKeySet,
    visibleConnectors,
    reasons,
    refreshReadiness,
    handleClose,
    handleToggleCustody,
    handleSyncNow,
    handlePrimaryConnect,
    handlePortalSignIn,
    handleCsvFileChange,
  };
}
