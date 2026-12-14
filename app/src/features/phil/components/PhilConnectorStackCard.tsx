import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Layers } from 'lucide-react';
import { integrationsApi } from '@api';
import type { ConnectorReadinessEntry } from '@api/domains/integrations';
import {
  resolveVaultConnectorSlug,
  type StagedConnectorCustody,
  type StagedConnectorStackItem,
} from '../runtime/stagedVaultLogin';
import { PhilConnectorCard, type ConnectorCardStatusState } from './PhilConnectorCard';
import { PHIL_CONNECT_CONFIRMED_EVENT } from './philConnectorPortingCard';
import stencil from './philConnectorStencil.module.css';

const OPEN_CONNECT_TOOLS_MODAL_EVENT = 'ml-open-connect-tools-modal';
const DONE_RUN_STATES = new Set(['completed', 'success', 'degraded']);

const isRec = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v));

function resolveRowStatus(
  e: ConnectorReadinessEntry | undefined,
  phase?: 'busy' | 'done',
): { state: ConnectorCardStatusState; label: string } {
  if (phase === 'busy' || e?.status === 'syncing' || e?.syncRunStatus === 'running') {
    const [s, t] = [e?.sliceIndex ?? 1, e?.estimatedSlices ?? null];
    return { state: 'porting', label: `Porting slice ${s}/${t && t > 0 ? t : 1}` };
  }
  const hasSynced = Object.values(e?.syncedCounts ?? {}).some(
    (n) => typeof n === 'number' && n > 0,
  );
  const runSt = (e?.syncRunStatus ?? '').toLowerCase();
  if (
    phase === 'done' ||
    (e?.connected && !e.reauthRequired && (DONE_RUN_STATES.has(runSt) || hasSynced))
  ) {
    return { state: 'reconciled', label: 'Reconciled' };
  }
  if (e?.connected && !e.reauthRequired && e.status !== 'error') {
    return { state: 'connected', label: 'Connected' };
  }
  return { state: 'needs_auth', label: 'Needs auth' };
}

interface PhilConnectorStackCardProps {
  items: readonly StagedConnectorStackItem[];
  nonprofitId: string | null | undefined;
  allowApprove?: boolean;
  syncSummary?: string | null;
}

export function PhilConnectorStackCard(p: PhilConnectorStackCardProps): React.ReactElement {
  const { items, nonprofitId, allowApprove = true, syncSummary } = p;
  const [custodyByKey, setCustodyByKey] = useState<Record<string, StagedConnectorCustody>>(() =>
    Object.fromEntries(items.map((i) => [resolveVaultConnectorSlug(i.providerKey), i.custody])),
  );
  const [readiness, setReadiness] = useState<Record<string, ConnectorReadinessEntry>>({});
  const [localPhase, setLocalPhase] = useState<Record<string, 'busy' | 'done'>>({});
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => void (mountedRef.current = false);
  }, []);

  const refresh = useCallback(async () => {
    if (!nonprofitId?.trim() || typeof integrationsApi.getConnectorReadiness !== 'function') return;
    const res = await integrationsApi.getConnectorReadiness(nonprofitId).catch(() => null);
    if (res && mountedRef.current) setReadiness(res.byProvider);
  }, [nonprofitId]);

  useEffect(() => {
    void refresh();
    const onEvt = (ev: Event) => {
      const d = (ev as CustomEvent<Record<string, unknown> | undefined>).detail;
      const k = typeof d?.provider === 'string' ? resolveVaultConnectorSlug(d.provider) : '';
      if (k) setLocalPhase((m) => ({ ...m, [k]: d?.status === 'queued' ? 'busy' : 'done' }));
      void refresh();
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);
    return () => window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);
  }, [refresh]);

  const anyPorting = useMemo(
    () =>
      Object.values(localPhase).includes('busy') ||
      items.some((i) => {
        const e = readiness[resolveVaultConnectorSlug(i.providerKey)];
        return e?.status === 'syncing' || e?.syncRunStatus === 'running';
      }),
    [items, localPhase, readiness],
  );

  useEffect(() => {
    if (!anyPorting || !nonprofitId?.trim()) return undefined;
    const id = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(id);
  }, [anyPorting, nonprofitId, refresh]);

  const toggleCustody = (item: StagedConnectorStackItem) => {
    const slug = resolveVaultConnectorSlug(item.providerKey);
    const next: StagedConnectorCustody =
      (custodyByKey[slug] ?? item.custody) === 'mirrored' ? 'adopted' : 'mirrored';
    setCustodyByKey((prev) => ({ ...prev, [slug]: next }));
    if (nonprofitId?.trim() && typeof integrationsApi.setConnectorCustody === 'function') {
      void integrationsApi.setConnectorCustody(nonprofitId, slug, next).catch(() => null);
    }
  };

  const startPort = async (item: StagedConnectorStackItem) => {
    const slug = resolveVaultConnectorSlug(item.providerKey);
    if (!nonprofitId?.trim()) return;
    const custody = custodyByKey[slug] ?? item.custody;
    setLocalPhase((prev) => ({ ...prev, [slug]: 'busy' }));
    const res = await integrationsApi
      .syncConnector({ nonprofitId, provider: slug, fullSync: true, chunked: true, custody })
      .catch(() => null);
    const d = isRec(res?.data) ? res.data : null;
    const q = Boolean(
      d?.queued || d?.hasMore || d?.has_more || d?.status === 'running' || d?.status === 'syncing',
    );
    const detail = {
      provider: slug,
      providerName: item.providerName,
      status: q ? 'queued' : 'synced',
    };
    window.dispatchEvent(new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail }));
    if (mountedRef.current) setLocalPhase((prev) => ({ ...prev, [slug]: q ? 'busy' : 'done' }));
    await refresh();
  };

  const openDrawer = () => {
    const stackItems = items.map((i) => {
      const slug = resolveVaultConnectorSlug(i.providerKey);
      return { ...i, providerKey: slug, custody: custodyByKey[slug] ?? i.custody };
    });
    window.dispatchEvent(
      new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT, { detail: { stackItems } }),
    );
  };

  return (
    <div data-testid="phil-connector-stack-card" className={stencil.stackCard}>
      <div className={stencil.stackHeader}>
        <div className={stencil.titleRow}>
          <Layers size={15} style={{ color: 'var(--ml-color-accent-gold)' }} />
          <span className={stencil.title}>Your Stack Plan</span>
          <span className={stencil.pill}>{items.length} tools</span>
        </div>
        {syncSummary ? <span className={stencil.subtitle}>{syncSummary}</span> : null}
      </div>
      <div className={stencil.stackRows}>
        {items.map((item) => {
          const slug = resolveVaultConnectorSlug(item.providerKey);
          const custody = custodyByKey[slug] ?? item.custody;
          const st = resolveRowStatus(readiness[slug], localPhase[slug]);
          return (
            <PhilConnectorCard
              key={slug}
              compact={true}
              providerKey={slug}
              providerName={item.providerName}
              domain={item.domain}
              authMode={item.authMode}
              nonprofitId={nonprofitId}
              custody={custody}
              allowApprove={allowApprove}
              statusState={st.state}
              statusLabel={st.label}
              onToggleCustody={() => toggleCustody(item)}
              onStartPort={() => void startPort(item)}
              onConnected={() => void startPort({ ...item, custody })}
              cardTestId={`phil-stack-row-${slug}`}
              actionTestId={`phil-stack-action-${slug}`}
              statusTestId={`phil-stack-status-${slug}`}
              custodyTestId={`phil-stack-custody-${slug}`}
            />
          );
        })}
      </div>
      <div className={stencil.stackFooter}>
        <button
          type="button"
          data-testid="phil-stack-open-drawer-btn"
          onClick={openDrawer}
          className={stencil.secondaryBtn}
        >
          Open stack in Connect drawer <ExternalLink size={12} />
        </button>
      </div>
    </div>
  );
}
